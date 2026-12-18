import type { PoolClient } from 'pg';

export type PaidProvider = 'placadata' | 'credpro';
export const PAID_PROVIDER_CONCURRENCY = 3;

// Must run inside the same transaction that creates the reservation/lease.
// Legacy rows without a provider (during rollout) count against both providers.
export async function admitPaidProvider(db: Pick<PoolClient, 'query'>, provider: PaidProvider) {
  await db.query("SELECT pg_advisory_xact_lock(hashtextextended('paid-provider-admission:' || $1,0))", [provider]);
  const { rows: [active] } = await db.query<{ total: string }>(`
    SELECT (
      (SELECT count(*) FROM commercial_report_components
       WHERE provider=$1 AND state IN ('creating','polling') AND lease_until>clock_timestamp())
      +
      (SELECT count(*) FROM history_charge_reservations h JOIN jobs j ON j.id=h.job_id
       JOIN orders o ON o.id=j.order_id
       WHERE o.product_code NOT IN ('technical','full') AND j.kind='generate-report'
         AND j.status='processing' AND j.lease_until>clock_timestamp()
         AND (h.provider=$1 OR h.provider IS NULL))
    ) AS total`, [provider]);
  const count = Number(active?.total);
  return Number.isSafeInteger(count) && count >= 0 && count < PAID_PROVIDER_CONCURRENCY;
}
