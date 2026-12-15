import { approvedCommercialPlan, technicalFulfillmentConfiguration } from '../../catalog/application/commercial-plans.ts';
import {
  lockPlacadataBalance, placadataBalanceBlocked, placadataOperationalBalance, recordPlacadataBalanceFailure, remainingPlacadataBalance,
} from '../../shared/placadata-balance.ts';
import { quoteProviderGroups } from '../../shared/provider-pricing.ts';
import { PlacadataTechnicalReport } from '../../vehicles/infrastructure/placadata-technical-report.ts';
import { PlacadataInsufficientBalance } from '../../vehicles/infrastructure/placadata-billing.ts';
import { observeProviderRequest } from '../../shared/provider-request-ledger.ts';
import { trackServerCommerceEvent } from '../../observability/posthog.ts';
import {
  commercialComponentTransaction, completedCommercialPayload, processCommercialComponent,
  reconcileCommercialComponentTimeouts, stageCommercialComponents,
} from '../infrastructure/commercial-report-components.ts';

async function publishTechnicalOrder() {
  return commercialComponentTransaction(async db => {
    const { rows: [candidate] } = await db.query<{
      id: string; order_id: string; access_hash: string; guest_analytics_id: string | null;
    }>(`
      SELECT j.id, o.id AS order_id, o.guest_access_hash AS access_hash, o.guest_analytics_id
      FROM jobs j JOIN orders o ON o.id=j.order_id
      JOIN commercial_report_components c ON c.order_id=o.id AND c.provider='placadata' AND c.state='ready'
      WHERE o.product_code='technical' AND o.status='paid' AND o.guest_email_access
        AND o.created_at>now()-interval '30 days' AND j.kind='generate-report' AND j.status='pending'
      ORDER BY j.available_at LIMIT 1 FOR UPDATE OF o,j SKIP LOCKED
    `);
    if (!candidate) return null;
    const payload = await completedCommercialPayload(db, candidate.order_id);
    if (!payload || payload.plan !== 'technical') {
      await db.query("UPDATE jobs SET status='review' WHERE id=$1", [candidate.id]);
      return null;
    }
    await db.query(`
      INSERT INTO reports(order_id,token_hash,payload,expires_at)
      SELECT id,$2,$3,created_at+interval '30 days' FROM orders WHERE id=$1
    `, [candidate.order_id, candidate.access_hash, JSON.stringify(payload)]);
    await db.query("UPDATE orders SET status='ready' WHERE id=$1", [candidate.order_id]);
    await db.query("UPDATE jobs SET status='done' WHERE id=$1", [candidate.id]);
    // The published report is now the only copy of vehicle data from these components.
    await db.query('DELETE FROM commercial_report_components WHERE order_id=$1', [candidate.order_id]);
    return candidate;
  });
}

export async function runTechnicalReportJob(transport?: typeof fetch) {
  if (process.env.REPORT_WORKER_ENABLED !== 'true') return 'disabled';
  const completed = await publishTechnicalOrder();
  if (completed) {
    void trackServerCommerceEvent('report_generated', { plan: 'technical' }, completed.id, completed.guest_analytics_id);
    return 'done';
  }
  const config = technicalFulfillmentConfiguration();
  if (!config) return 'idle';

  const { candidate, expired, reviewed } = await commercialComponentTransaction(async db => {
    const expired = await reconcileCommercialComponentTimeouts(db);
    const { rows: reviewed } = await db.query<{ id: string; guest_analytics_id: string|null }>(`
      UPDATE jobs j SET status='review'
      FROM orders o JOIN commercial_report_components c ON c.order_id=o.id
      WHERE j.order_id=o.id AND o.product_code='technical' AND c.state IN ('uncertain','failed')
        AND j.kind='generate-report' AND j.status='pending'
      RETURNING j.id, o.guest_analytics_id
    `);
    const { rows: [order] } = await db.query<{
      id: string; order_id: string; price_cents: number; guest_provider_cost_cents: number | null;
      guest_analytics_id: string | null; component_state: string | null;
      staged_cost_cents: number | null; reserved_at: Date | null; guest_technical_groups: string[];
    }>(`
      SELECT j.id,o.id AS order_id,o.price_cents,o.guest_provider_cost_cents,o.guest_analytics_id,
             c.state AS component_state,h.cost_cents AS staged_cost_cents,h.reserved_at,o.guest_technical_groups
      FROM jobs j JOIN orders o ON o.id=j.order_id
      LEFT JOIN commercial_report_components c ON c.order_id=o.id AND c.provider='placadata'
      LEFT JOIN history_charge_reservations h ON h.job_id=j.id
      WHERE o.product_code='technical' AND o.status='paid' AND o.guest_email_access AND o.checkout_mode='production'
        AND o.created_at>now()-interval '30 days' AND o.guest_technical_groups IS NOT NULL
        AND 1=(SELECT COUNT(*) FROM payments p WHERE p.order_id=o.id AND p.status='approved'
               AND p.amount_cents=o.price_cents AND p.refunded_cents=0 AND p.currency='BRL')
        AND j.kind='generate-report' AND j.status='pending' AND j.available_at<=now()
        AND (c.state IS NULL OR c.state='queued')
      ORDER BY j.available_at LIMIT 1 FOR UPDATE OF o,j SKIP LOCKED
    `);
    if (!order) return { candidate: null, expired, reviewed };
    await lockPlacadataBalance(db);
    const balance = placadataOperationalBalance();
    if (!balance || await placadataBalanceBlocked(db, balance.observedAt)) {
      return { candidate: null, expired, reviewed };
    }

    const queued = order.component_state === 'queued';
    const plan = approvedCommercialPlan('technical', order.price_cents, process.env, true);
    if (!plan || !plan.components.every(component => component.groups.length === order.guest_technical_groups.length &&
      component.groups.every(group => order.guest_technical_groups.includes(group)))) {
      return { candidate: null, expired, reviewed };
    }
    const quote = await quoteProviderGroups(db, 'placadata', order.guest_technical_groups);
    if (!quote || quote.costCents <= 0 || quote.costCents > plan.costCents) return { candidate: null, expired, reviewed };
    // The queued component's cost is immutable. A higher live quote requires reconciliation before dispatch.
    if (queued && (!order.staged_cost_cents || quote.costCents > order.staged_cost_cents)) return { candidate: null, expired, reviewed };
    const cost = queued ? order.staged_cost_cents : quote.costCents;
    if (!cost || !order.guest_provider_cost_cents || cost > order.guest_provider_cost_cents || cost >= order.price_cents) {
      return { candidate: null, expired, reviewed };
    }
    const excludedFromBalance = queued && order.reserved_at && order.reserved_at.getTime() < Date.parse(balance.observedAt);
    if (await remainingPlacadataBalance(db, balance) < (excludedFromBalance ? cost : 0)) {
      return { candidate: null, expired, reviewed };
    }
    const { rows: [usage] } = await db.query<{ cents: string }>(`
      SELECT COALESCE(SUM(h.cost_cents),0) AS cents
      FROM history_charge_reservations h JOIN jobs j ON j.id=h.job_id JOIN orders o ON o.id=j.order_id
      WHERE o.guest_access_hash IS NOT NULL AND h.reserved_at >= date_trunc('day',now()) AND h.job_id<>$1
    `, [order.id]);
    if (Number(usage.cents) + cost > config.dailyLimit) return { candidate: null, expired, reviewed };
    if (queued) {
      await db.query('UPDATE history_charge_reservations SET reserved_at=clock_timestamp() WHERE job_id=$1', [order.id]);
    } else {
      const staged = await stageCommercialComponents(db, order.order_id, true, quote);
      if (!staged) return { candidate: null, expired, reviewed };
      await db.query('INSERT INTO history_charge_reservations(job_id,cost_cents) VALUES($1,$2)', [order.id, cost]);
    }
    return { candidate: order, expired, reviewed };
  });
  for (const operationId of expired) observeProviderRequest(operationId,'finished');
  for (const job of reviewed) {
    trackServerCommerceEvent('report_generation_failed', { plan:'technical', reason:'review' }, job.id, job.guest_analytics_id);
  }
  if (!candidate) return 'idle';

  const adapter = new PlacadataTechnicalReport(config.key, transport);
  const result = await processCommercialComponent({
    provider: 'placadata', environment: 'production',
    async create(plate, groups) {
      const start = performance.now();
      const duration = () => Math.round(performance.now()-start);
      void trackServerCommerceEvent('report_processing_started', { plan: 'technical' }, candidate.id, candidate.guest_analytics_id);
      try {
        const payload = await adapter.lookup(plate, groups);
        return { kind: 'ready', payload, charge: { outcome: 'succeeded', chargeState: 'estimated', durationMs: duration() } };
      } catch (error) {
        await recordPlacadataBalanceFailure(error);
        if (!(error instanceof PlacadataInsufficientBalance)) throw error;
        return { kind: 'failed', charge: { outcome: 'insufficient_balance', chargeState: 'uncertain', httpStatus: 402, durationMs: duration() } };
      }
    },
  }, candidate.order_id);
  if (result === 'ready') {
    const published = await publishTechnicalOrder();
    if (published) {
      void trackServerCommerceEvent('report_generated', { plan: 'technical' }, published.id, published.guest_analytics_id);
    }
  }
  return result;
}
