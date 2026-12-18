import { providerCircuitOpen } from '../../shared/provider-circuit';
import type { PoolClient } from 'pg';
import { lockPlacadataBalance, placadataOperationalBalance, remainingPlacadataBalance } from '../../shared/placadata-balance';
import { positiveCents } from '../../vehicles/application/history-config';

export async function reserveGuestCapacity(db: PoolClient, quote: number, commercialV1 = false, placadataQuote = quote) {
  const limit = positiveCents(process.env.GUEST_DAILY_PROVIDER_LIMIT_CENTS);
  if (!limit || quote > limit) throw Error('GUEST_CAPACITY_UNAVAILABLE');
  await lockPlacadataBalance(db);
  if (commercialV1) {
    if (await providerCircuitOpen(db, 'placadata')) throw Error('GUEST_CAPACITY_UNAVAILABLE');
    const { rows: [queued] } = await db.query<{ total: string }>(`
      SELECT count(*) AS total FROM orders
      WHERE (product_code IN ('technical','full') OR guest_commercial_report)
        AND (status IN ('paid','processing') OR (status='pending' AND guest_checkout_expires_at>now()))
        AND NOT EXISTS (
          SELECT 1 FROM jobs WHERE order_id=orders.id AND kind='generate-report' AND status='review'
        )`);
    if (Number(queued.total) >= 5) throw Error('GUEST_CAPACITY_UNAVAILABLE');
  }
  const balance = placadataOperationalBalance();
  if ((commercialV1 && !balance) || (balance && await remainingPlacadataBalance(db, balance) < placadataQuote)) {
    throw Error('GUEST_CAPACITY_UNAVAILABLE');
  }
  const { rows: [usage] } = await db.query<{ cents: string }>(
    `SELECT COALESCE(SUM(cost_cents),0) AS cents FROM (
       SELECT h.cost_cents FROM history_charge_reservations h
       JOIN jobs j ON j.id=h.job_id JOIN orders o ON o.id=j.order_id
       WHERE o.guest_access_hash IS NOT NULL AND h.reserved_at >= date_trunc('day',now())
       UNION ALL
       SELECT o.guest_provider_cost_cents FROM orders o
       WHERE o.guest_provider_cost_cents IS NOT NULL
         AND (o.status IN ('paid','processing')
           OR (o.status='pending' AND o.guest_checkout_expires_at > now()-interval '24 hours'))
         AND NOT EXISTS (SELECT 1 FROM jobs j JOIN history_charge_reservations h ON h.job_id=j.id
                         WHERE j.order_id=o.id AND j.kind='generate-report')
     ) AS exposure`,
  );
  if (Number(usage.cents) + quote > limit) throw Error('GUEST_CAPACITY_UNAVAILABLE');
}
