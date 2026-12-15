import type { PoolClient } from 'pg';
import { posthogConfiguration, trackServerCommerceEvent } from '../observability/posthog.ts';
import { database } from './db.ts';

type Queryable = Pick<PoolClient, 'query'>;
export type LedgerProvider = 'placadata' | 'api_placas' | 'credpro';
type ProviderPlan = 'free' | 'basic' | 'technical' | 'provenance' | 'complete' | 'full';

type RequestStart = {
  operationId: string;
  provider: LedgerProvider;
  endpoint: string;
  groups: readonly string[];
  plan: ProviderPlan;
  environment: 'production' | 'sandbox';
  estimatedCostCents: number;
};

type RequestResult = {
  outcome: 'succeeded' | 'not_found' | 'insufficient_balance' | 'failed' | 'uncertain';
  chargeState: 'estimated' | 'confirmed' | 'not_charged' | 'uncertain';
  confirmedCostCents?: number;
  httpStatus?: number;
  durationMs?: number;
};

export async function beginProviderRequest(db: Queryable, request: RequestStart) {
  if (request.groups.some(group => !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(group))) {
    throw Error('INVALID_PROVIDER_GROUPS');
  }
  const groups = [...new Set(request.groups)].sort();
  const result = await db.query(
    `INSERT INTO provider_requests(operation_id,provider,endpoint,groups,plan,environment,estimated_cost_cents)
     VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(operation_id) DO NOTHING`,
    [request.operationId, request.provider, request.endpoint, groups, request.plan, request.environment, request.estimatedCostCents],
  );
  return result.rowCount === 1;
}

export async function finishProviderRequest(operationId: string, result: RequestResult, db: Queryable = database()) {
  const updated = await db.query(
    `UPDATE provider_requests SET outcome=$2,charge_state=$3,confirmed_cost_cents=$4,
       http_status=$5,duration_ms=$6,finished_at=clock_timestamp()
     WHERE operation_id=$1 AND outcome='reserved'`,
    [operationId, result.outcome, result.chargeState, result.confirmedCostCents ?? null,
      result.httpStatus ?? null, result.durationMs ?? null],
  );
  return updated.rowCount === 1;
}

// Read only committed accounting rows. Telemetry errors never alter accounting or fulfillment.
export function observeProviderRequest(operationId: string, phase: 'started' | 'finished') {
  if (!posthogConfiguration()) return;
  void (async () => {
    try {
      const { rows: [row] } = await database().query<{
        provider: LedgerProvider; endpoint: string; plan: ProviderPlan; environment: string;
        outcome: 'reserved' | RequestResult['outcome']; charge_state: string;
        estimated_cost_cents: number; confirmed_cost_cents: number | null;
        http_status: number | null; duration_ms: number | null;
      }>(`SELECT provider,endpoint,plan,environment,outcome,charge_state,estimated_cost_cents,
          confirmed_cost_cents,http_status,duration_ms FROM provider_requests WHERE operation_id=$1`, [operationId]);
      if (!row) return;
      const properties = {
        provider: row.provider === 'api_placas' ? 'apiplacas' : row.provider,
        endpoint: row.endpoint, plan: row.plan, environment: row.environment, source: 'external',
        costCents: row.confirmed_cost_cents ?? row.estimated_cost_cents,
        httpStatus: row.http_status, durationMs: row.duration_ms,
      };
      if (phase === 'started') {
        trackServerCommerceEvent('provider_request_started', properties, operationId);
        return;
      }
      if (row.outcome === 'reserved') return;
      const success = row.outcome === 'succeeded' || row.outcome === 'not_found';
      const reason = row.outcome === 'insufficient_balance' ? 'insufficient_balance'
        : row.outcome === 'uncertain' ? 'charge_uncertain' : row.outcome === 'failed' ? 'provider_failed'
          : row.outcome === 'not_found' ? 'not_found' : undefined;
      const outcome = { ...properties, reason };
      trackServerCommerceEvent(success ? 'provider_request_completed' : 'provider_request_failed', outcome, operationId);
      if (row.outcome === 'insufficient_balance') trackServerCommerceEvent('provider_insufficient_balance', outcome, operationId);
      if (row.charge_state === 'confirmed') trackServerCommerceEvent('provider_charge_confirmed', outcome, operationId);
      if (row.charge_state === 'uncertain') trackServerCommerceEvent('provider_charge_uncertain', outcome, operationId);
    } catch {
      // PostHog is independent from the request ledger.
    }
  })();
}
