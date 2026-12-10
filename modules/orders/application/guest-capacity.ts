import type { PoolClient } from 'pg';
import { positiveCents } from '../../vehicles/application/history-config';

export async function reserveGuestCapacity(db: PoolClient, quote: number) {
  const limit = positiveCents(process.env.GUEST_DAILY_PROVIDER_LIMIT_CENTS);
  if (!limit || quote > limit) throw Error('GUEST_CAPACITY_UNAVAILABLE');
  await db.query("SELECT pg_advisory_xact_lock(hashtextextended('guest-provider-budget', 0))");
  const { rows: [usage] } = await db.query<{ cents: string }>(
    `SELECT COALESCE(SUM(cost_cents),0) AS cents FROM (
       SELECT h.cost_cents FROM history_charge_reservations h
       JOIN jobs j ON j.id=h.job_id JOIN orders o ON o.id=j.order_id
       WHERE o.guest_access_hash IS NOT NULL AND h.reserved_at >= date_trunc('day',now())
       UNION ALL
       SELECT v.cost_cents FROM vehicle_preview_reservations v WHERE v.reserved_at >= date_trunc('day',now())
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
