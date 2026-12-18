import { providerCircuitOpen } from '../../shared/provider-circuit.ts';
import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { approvedCommercialPlan, type CommercialPlanComponent } from '../../catalog/application/commercial-plans.ts';
import { database } from '../../shared/db.ts';
import { beginProviderRequest, finishProviderRequest, observeProviderRequest } from '../../shared/provider-request-ledger.ts';
import { quoteProviderGroups } from '../../shared/provider-pricing.ts';
import { commercialResearchPollDelay, liveProvenanceResult, technicalResult } from '../domain/commercial-research.ts';

type RequestResult = Parameters<typeof finishProviderRequest>[1];
type Provider = CommercialPlanComponent['provider'];
type Plan = 'technical' | 'full';

type Component = {
  operation_id: string;
  order_id: string;
  provider: Provider;
  state: 'creating' | 'polling';
  external_reference: string | null;
  attempts: number;
  plate: string;
  groups: string[];
  estimated_cost_cents: number;
};

type StepResult =
  | { kind: 'submitted'; reference: string }
  | { kind: 'pending' }
  | { kind: 'ready'; payload: unknown; charge: RequestResult }
  | { kind: 'failed'; charge: RequestResult };

const fundingCondition = `1 = (SELECT COUNT(*) FROM payments p
  WHERE p.order_id = o.id AND p.status = 'approved') AND EXISTS (SELECT 1 FROM payments p
  WHERE p.order_id = o.id AND p.status = 'approved' AND p.amount_cents = o.price_cents
    AND p.refunded_cents = 0 AND p.currency = 'BRL')`;

// Run within the transaction that owns the paid order and its provider finance reservation.
export async function stageCommercialComponents(
  db: PoolClient, orderId: string, fulfillment = false,
  technicalQuote?: NonNullable<Awaited<ReturnType<typeof quoteProviderGroups>>>,
) {
  const { rows: [order] } = await db.query<{
    product_code: Plan; price_cents: number; guest_provider_cost_cents: number | null; guest_technical_groups: string[] | null;
  }>(
    `SELECT o.product_code,o.price_cents,o.guest_provider_cost_cents,o.guest_technical_groups FROM orders o
     WHERE o.id=$1 AND o.checkout_mode='production' AND o.product_code IN ('technical','full')
       AND o.guest_email_access AND o.status='paid' AND ${fundingCondition}
     FOR UPDATE`, [orderId],
  );
  if (!order) return false;
  const existing = await db.query('SELECT 1 FROM commercial_report_components WHERE order_id=$1 LIMIT 1', [orderId]);
  if (existing.rowCount) return false;
  const plan = approvedCommercialPlan(order.product_code, order.price_cents, process.env, fulfillment);
  if (!plan || !order.guest_provider_cost_cents) throw Error('COMPONENT_BUDGET_UNAVAILABLE');
  const requested = order.guest_technical_groups;
  const {rows:[fullQuote]} = order.product_code === 'full' ? await db.query<{placadata_groups:string[];credpro_items:string[];placadata_cost_cents:number;credpro_cost_cents:number}>(
    'SELECT placadata_groups,credpro_items,placadata_cost_cents,credpro_cost_cents FROM commercial_full_order_quotes WHERE order_id=$1', [orderId]) : {rows:[]};
  if (order.product_code==='full' && (!fullQuote || fullQuote.placadata_cost_cents+fullQuote.credpro_cost_cents!==order.guest_provider_cost_cents ||
      plan.components.some(component=>{const groups=component.provider==='placadata'?fullQuote.placadata_groups:fullQuote.credpro_items;
        return groups.length!==component.groups.length || !groups.every(group=>component.groups.includes(group));}))) throw Error('COMPONENT_COMPOSITION_CHANGED');
  if (order.product_code === 'technical' && (!requested || requested.length !== plan.components[0].groups.length ||
      !requested.every(group => plan.components[0].groups.includes(group)))) throw Error('COMPONENT_COMPOSITION_CHANGED');
  const components = await Promise.all(plan.components.map(async component => ({
    ...component,
    quote: order.product_code === 'technical' && technicalQuote
      ? technicalQuote : await quoteProviderGroups(db, component.provider, component.groups),
  })));
  const cost = components.reduce((total, component) => total + (component.quote?.costCents ?? Infinity), 0);
  if (cost > order.guest_provider_cost_cents || cost >= order.price_cents) throw Error('COMPONENT_BUDGET_UNAVAILABLE');
  for (const { provider, groups, costCents, quote } of components) {
    const booked = fullQuote ? (provider==='placadata'?fullQuote.placadata_cost_cents:fullQuote.credpro_cost_cents) : costCents;
    if (!quote || quote.costCents <= 0 || quote.costCents > costCents || quote.costCents > booked) throw Error('COMPONENT_BUDGET_UNAVAILABLE');
    const operationId = randomUUID();
    if (!await beginProviderRequest(db, {
      operationId, orderId, provider, plan: order.product_code, environment: 'production',
      endpoint: provider === 'placadata' ? 'vehicle-technical' : 'vehicle-research',
      groups, estimatedCostCents: quote.costCents, unitPrices: quote.unitPrices,
    })) throw Error('DUPLICATE_COMPONENT_OPERATION');
    await db.query(
      'INSERT INTO commercial_report_components(operation_id,order_id,provider) VALUES ($1,$2,$3)',
      [operationId, orderId, provider],
    );
  }
  return true;
}

// Commit the lease before calling an external adapter. Never reclaim an interrupted creation.
export async function claimCommercialComponent(db: PoolClient, provider: Provider, orderId?: string) {
  await db.query("SELECT pg_advisory_xact_lock(hashtextextended('paid-provider-admission:' || $1,0))", [provider]);
  if (await providerCircuitOpen(db, provider)) return;
  const { rows: [active] } = await db.query<{ total: string }>(`
    SELECT count(*) AS total FROM commercial_report_components
    WHERE provider=$1 AND state IN ('creating','polling') AND lease_until>clock_timestamp()`, [provider]);
  if (Number(active.total) >= 3) return;

  const { rows: [component] } = await db.query<Component>(
    `WITH candidate AS (
       SELECT j.operation_id, c.plate, r.groups, r.estimated_cost_cents
       FROM commercial_report_components j
       JOIN orders o ON o.id=j.order_id
       JOIN consultations c ON c.id=o.consultation_id
       JOIN provider_requests r ON r.operation_id=j.operation_id
       WHERE j.provider=$1 AND ($2::uuid IS NULL OR o.id=$2) AND o.checkout_mode='production' AND o.status='paid'
         AND r.environment='production' AND r.outcome='reserved' AND o.created_at>now()-interval '30 days' AND ${fundingCondition}
         AND EXISTS (SELECT 1 FROM jobs g WHERE g.order_id=o.id AND g.kind='generate-report' AND g.status='pending')
         AND j.attempts<9
         AND ((j.state IN ('queued','awaiting_result') AND j.available_at<=now()) OR
              (j.state='polling' AND j.lease_until<now()))
       ORDER BY j.available_at
       LIMIT 1 FOR UPDATE OF o,j SKIP LOCKED
     )
     UPDATE commercial_report_components j
     SET state=CASE WHEN j.state='queued' THEN 'creating' ELSE 'polling' END,
         attempts=j.attempts+1, lease_until=clock_timestamp()+interval '90 seconds', updated_at=clock_timestamp()
     FROM candidate
     WHERE j.operation_id=candidate.operation_id
     RETURNING j.operation_id,j.order_id,j.provider,j.state,j.external_reference,j.attempts,candidate.plate,candidate.groups,candidate.estimated_cost_cents`,
    [provider, orderId ?? null],
  );
  return component;
}

export async function reconcileCommercialComponentTimeouts(db: PoolClient) {
  const { rows } = await db.query<{ operation_id: string }>(
    `WITH expired AS (
       SELECT operation_id FROM commercial_report_components
       WHERE lease_until<now() AND (state='creating' OR (state='polling' AND attempts>=9))
       LIMIT 25 FOR UPDATE SKIP LOCKED
     )
     UPDATE commercial_report_components j SET state='uncertain',lease_until=NULL,updated_at=clock_timestamp()
     FROM expired WHERE j.operation_id=expired.operation_id RETURNING j.operation_id`,
  );
  for (const operation of rows) {
    await finishProviderRequest(operation.operation_id, { outcome: 'uncertain', chargeState: 'uncertain' }, db);
  }
  return rows.map(row => row.operation_id);
}

// The adapter supplies an explicit receipt and normalized DTO. Keep only approved output fields.
export async function finishCommercialComponent(db: PoolClient, job: Component, step: StepResult) {
  const funded = await db.query(
    `SELECT o.id FROM orders o WHERE o.id=$1 AND o.status='paid' AND ${fundingCondition} FOR UPDATE`,
    [job.order_id],
  );
  if (funded.rowCount !== 1) return false;
  let state: 'awaiting_result' | 'ready' | 'failed' | 'uncertain';
  let delay = 0;
  let reference = job.external_reference;
  let result: unknown;
  let charge: RequestResult | undefined;
  if (step.kind === 'submitted' || step.kind === 'pending') {
    if (step.kind === 'submitted') {
      if (job.state !== 'creating' || !/^[a-zA-Z0-9_-]{1,128}$/.test(step.reference)) throw Error('INVALID_RESEARCH_REFERENCE');
      reference = step.reference;
    } else if (job.state !== 'polling') {
      throw Error('INVALID_RESEARCH_STATE');
    }
    if (job.provider !== 'credpro' || !reference) throw Error('INVALID_RESEARCH_REFERENCE');
    const nextDelay = commercialResearchPollDelay(job.attempts);
    state = nextDelay === undefined ? 'uncertain' : 'awaiting_result';
    if (nextDelay === undefined) charge = { outcome: 'uncertain', chargeState: 'uncertain' };
    delay = nextDelay ?? 0;
  } else {
    state = step.kind;
    charge = step.charge;
    if (step.kind === 'ready') {
      const payload = job.provider === 'placadata' ? technicalResult.parse(step.payload) : liveProvenanceResult.parse(step.payload);
      const returnedPlate = 'vehicleIdentity' in payload ? payload.vehicleIdentity.plate : payload.plate;
      if (returnedPlate !== job.plate || step.charge.outcome !== 'succeeded') throw Error('COMPONENT_RESULT_INVALID');
      result = payload;
    }
  }
  const updated = await db.query(
    `UPDATE commercial_report_components j
     SET state=$2,external_reference=$3,available_at=clock_timestamp()+$4*interval '1 second',
         result=$5,lease_until=NULL,updated_at=clock_timestamp()
     FROM orders o
     WHERE j.operation_id=$1 AND j.attempts=$6 AND j.state=$7 AND j.lease_until>clock_timestamp()
       AND o.id=j.order_id AND o.status='paid' AND ${fundingCondition}`,
    [job.operation_id, state, reference, delay, result === undefined ? null : JSON.stringify(result), job.attempts, job.state],
  );
  if (updated.rowCount !== 1) return false;
  if (charge && !await finishProviderRequest(job.operation_id, charge, db)) throw Error('COMPONENT_LEDGER_NOT_FINALIZED');
  return true;
}


export async function commercialComponentTransaction<T>(action: (db: PoolClient) => Promise<T>) {
  const db = await database().connect();
  try {
    await db.query('BEGIN');
    const result = await action(db);
    await db.query('COMMIT');
    return result;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }
}

export type ProductionResearchAdapter = {
  environment: 'production';
  provider: Provider;
  create: (plate: string, items: readonly string[], operationId: string, reservedCostCents: number) => Promise<StepResult>;
  poll?: (reference: string, plate: string, items: readonly string[], reservedCostCents: number) => Promise<StepResult>;
};

export async function processCommercialComponent(adapter: ProductionResearchAdapter, orderId?: string) {
  if (process.env.REPORT_WORKER_ENABLED !== 'true' || adapter.environment !== 'production' ||
      (adapter.provider === 'credpro' && (process.env.CREDPRO_MODE !== 'live' ||
        process.env.FEATURE_CREDPRO_LIVE_ENABLED !== 'true' || !adapter.poll))) return 'disabled';

  const { job, expired } = await commercialComponentTransaction(async db => ({
    expired: await reconcileCommercialComponentTimeouts(db),
    job: await claimCommercialComponent(db, adapter.provider, orderId),
  }));
  for (const operationId of expired) observeProviderRequest(operationId, 'finished');
  if (!job) return 'idle';
  if (job.state === 'creating') observeProviderRequest(job.operation_id, 'started');

  let result: StepResult;
  try {
    result = job.external_reference && adapter.poll
      ? await adapter.poll(job.external_reference, job.plate, job.groups, job.estimated_cost_cents)
      : await adapter.create(job.plate, job.groups, job.operation_id, job.estimated_cost_cents);
  } catch {
    // A creation with no confirmed reference expires to review. Polling an existing reference is safe.
    if (job.state === 'creating') return 'creation_uncertain';
    result = { kind: 'pending' };
  }
  if (!await commercialComponentTransaction(db => finishCommercialComponent(db, job, result))) return 'lease_lost';
  observeProviderRequest(job.operation_id, 'finished');
  return result.kind;
}

// Call from a funded publication transaction. A partial Full report never becomes deliverable.
export async function completedCommercialPayload(db: PoolClient, orderId: string) {
  const { rows: [order] } = await db.query<{ product_code: Plan; plate: string }>(
    `SELECT o.product_code,c.plate FROM orders o JOIN consultations c ON c.id=o.consultation_id
     WHERE o.id=$1 AND o.checkout_mode='production' AND o.status='paid'
       AND o.guest_email_access AND o.created_at>now()-interval '30 days'
       AND o.product_code IN ('technical','full') AND ${fundingCondition}
     FOR UPDATE OF o`, [orderId],
  );
  if (!order) return undefined;
  const { rows } = await db.query<{ provider: Provider; result: unknown }>(
    `SELECT j.provider,j.result FROM commercial_report_components j
     JOIN provider_requests r ON r.operation_id=j.operation_id
     WHERE j.order_id=$1 AND j.state='ready' AND r.environment='production' AND r.outcome='succeeded'`, [orderId],
  );
  const technical = technicalResult.safeParse(rows.find(row => row.provider === 'placadata')?.result);
  if (!technical.success || technical.data.vehicleIdentity.plate !== order.plate ||
      (!technical.data.fipe.length && !Object.keys(technical.data.technical).length)) return undefined;
  if (order.product_code === 'technical') return { plan: 'technical' as const, ...technical.data };

  const provenance = liveProvenanceResult.safeParse(rows.find(row => row.provider === 'credpro')?.result);
  if (!provenance.success || provenance.data.plate !== order.plate) return undefined;
  const { environment: _environment, plate: _plate, ...categories } = provenance.data;
  if (!Object.values(categories).some(status => status === 'found' || status === 'not_found')) return undefined;
  return { plan: 'full' as const, ...technical.data, provenance: categories };
}


export async function purgeExpiredCommercialComponentResults(db: Pick<PoolClient, 'query'> = database()) {
  const result = await db.query(`
    DELETE FROM commercial_report_components WHERE operation_id IN (
      SELECT c.operation_id FROM commercial_report_components c JOIN orders o ON o.id=c.order_id
      WHERE c.state='ready' AND (o.status='refunded' OR o.created_at<=clock_timestamp()-interval '30 days')
      LIMIT 100 FOR UPDATE OF c SKIP LOCKED
    )`);
  return result.rowCount ?? 0;
}
