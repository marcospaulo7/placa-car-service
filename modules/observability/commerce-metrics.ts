import { database } from '../shared/db';
import { summarizeCommerceMetrics, type CommerceSnapshot } from './commerce-summary';

export async function commerceMetrics(days: number) {
  const { rows: [snapshot] } = await database().query<{ data: CommerceSnapshot }>(
    `WITH clock AS (
       SELECT (now() AT TIME ZONE 'UTC')::date AS today
     ), period AS (
       SELECT today, today - ($1::integer - 1) AS since_day,
              date_trunc('month', today::timestamp)::date AS month_start FROM clock
     ), counters AS (
       SELECT c.day, c.event, c.hits, c.latency_samples, c.latency_total_ms
       FROM commerce_daily_counters c CROSS JOIN period p
       WHERE c.day BETWEEN p.since_day AND p.today
     ), preview_cost AS (
       SELECT (v.reserved_at AT TIME ZONE 'UTC')::date AS day,
              COUNT(*) AS calls, SUM(v.cost_cents) AS cents
       FROM vehicle_preview_reservations v CROSS JOIN period p
       WHERE v.budget_scope='v1' AND
         v.reserved_at >= (LEAST(p.since_day,p.month_start)::timestamp AT TIME ZONE 'UTC')
       GROUP BY 1
     ), eligible_orders AS (
       SELECT id, product_code, status, price_cents, created_at, guest_preview_receipt_hash, guest_preview_receipt_day
       FROM orders o CROSS JOIN period p
       WHERE o.guest_commercial_v1
         AND (o.created_at >= (p.since_day::timestamp AT TIME ZONE 'UTC')
              OR o.guest_preview_receipt_day BETWEEN p.since_day AND p.today)
     ), order_facts AS (
       SELECT e.*,
         (status IN ('paid','processing','ready') AND
          (SELECT COUNT(*) FROM payments p WHERE p.order_id=e.id AND p.status='approved')=1 AND
          EXISTS (SELECT 1 FROM payments p WHERE p.order_id=e.id AND p.status='approved'
                  AND p.refunded_cents=0 AND p.amount_cents=e.price_cents AND p.currency='BRL')) AS confirmed,
         COALESCE((SELECT SUM(r.cost_cents) FROM jobs j
                   JOIN history_charge_reservations r ON r.job_id=j.id WHERE j.order_id=e.id),0) AS provider_cost
       FROM eligible_orders e
     ), sales AS (
       SELECT (created_at AT TIME ZONE 'UTC')::date AS day, product_code AS product,
              COUNT(*) AS orders, COUNT(*) FILTER (WHERE confirmed) AS confirmed,
              COUNT(*) FILTER (WHERE confirmed AND status='ready') AS delivered,
              COALESCE(SUM(price_cents) FILTER (WHERE confirmed),0) AS revenue,
              COALESCE(SUM(provider_cost),0) AS provider_cost
       FROM order_facts CROSS JOIN period p
       WHERE created_at >= (p.since_day::timestamp AT TIME ZONE 'UTC')
       GROUP BY 1,2
     ), conversions AS (
       SELECT guest_preview_receipt_day AS day, COUNT(DISTINCT guest_preview_receipt_hash) AS confirmed
       FROM order_facts CROSS JOIN period p
       WHERE confirmed AND guest_preview_receipt_day BETWEEN p.since_day AND p.today
       GROUP BY 1
     )
     SELECT jsonb_build_object(
       'today',p.today,'since',p.since_day,'monthStart',p.month_start,
       'events',COALESCE((SELECT jsonb_agg(to_jsonb(c)) FROM counters c),'[]'::jsonb),
       'previewCost',COALESCE((SELECT jsonb_agg(to_jsonb(c)) FROM preview_cost c),'[]'::jsonb),
       'sales',COALESCE((SELECT jsonb_agg(to_jsonb(s)) FROM sales s),'[]'::jsonb),
       'conversions',COALESCE((SELECT jsonb_agg(to_jsonb(c)) FROM conversions c),'[]'::jsonb)
     ) AS data FROM period p`,
    [days],
  );
  return summarizeCommerceMetrics(snapshot.data);
}
