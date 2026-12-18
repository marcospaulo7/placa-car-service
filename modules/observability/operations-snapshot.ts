import { database } from '../shared/db';

// PostgreSQL is the source of truth. No plate, email, report payload, provider ID or token is selected.
export async function operationsSnapshot() {
  const { rows: [row] } = await database().query<{ data: unknown }>(`
    WITH clock AS (SELECT now() AS instant, date_trunc('month',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' AS month_start),
    funded AS (
      SELECT o.id,o.product_code,o.status,o.price_cents,o.created_at
      FROM orders o CROSS JOIN clock c
      WHERE o.checkout_mode='production' AND o.created_at>=c.month_start
        AND (SELECT count(*) FROM payments p WHERE p.order_id=o.id AND p.status='approved')=1
        AND EXISTS (SELECT 1 FROM payments p WHERE p.order_id=o.id AND p.status='approved'
          AND p.refunded_cents=0 AND p.amount_cents=o.price_cents AND p.currency='BRL')
        AND o.status IN ('paid','processing','ready','failed')
    ), plans AS (
      SELECT product_code AS plan,count(*) AS funded_orders,
        count(*) FILTER (WHERE status='ready') AS ready_orders,sum(price_cents) AS gross_cents
      FROM funded GROUP BY 1
    ), costs AS (
      SELECT provider,plan,count(*) AS requests,
        COALESCE(sum(confirmed_cost_cents) FILTER (WHERE charge_state='confirmed'),0) AS confirmed_cents,
        COALESCE(sum(estimated_cost_cents) FILTER (WHERE charge_state IN ('reserved','estimated','uncertain')),0) AS unconfirmed_cents,
        count(*) FILTER (WHERE charge_state='uncertain') AS uncertain_requests
      FROM provider_requests CROSS JOIN clock c
      WHERE environment='production' AND started_at>=c.month_start GROUP BY 1,2
    ), review AS (
      SELECT count(*) AS review_jobs FROM jobs j JOIN orders o ON o.id=j.order_id
      WHERE o.checkout_mode='production' AND j.status='review'
        AND o.created_at>now()-interval '30 days'
    ), review_reasons AS (
      SELECT reason,count(*) AS total FROM (
        SELECT CASE
          WHEN j.kind='deliver-report' THEN 'delivery_review'
          WHEN o.status<>'paid' OR (SELECT count(*) FROM payments p WHERE p.order_id=o.id AND p.status='approved')<>1
            OR NOT EXISTS(SELECT 1 FROM payments p WHERE p.order_id=o.id AND p.status='approved'
              AND p.amount_cents=o.price_cents AND p.refunded_cents=0 AND p.currency='BRL') THEN 'payment_review'
          WHEN EXISTS(SELECT 1 FROM provider_requests r WHERE r.order_id=o.id
              AND r.environment='production' AND r.charge_state IN ('reserved','estimated','uncertain'))
            THEN 'charge_review'
          WHEN EXISTS(SELECT 1 FROM commercial_report_components c WHERE c.order_id=o.id AND c.state IN ('failed','uncertain'))
            THEN 'component_review'
          WHEN EXISTS(SELECT 1 FROM reports r WHERE r.order_id=o.id) THEN 'report_exists'
          ELSE 'manual_investigation'
        END AS reason
        FROM jobs j JOIN orders o ON o.id=j.order_id
        WHERE o.checkout_mode='production' AND j.status='review' AND o.created_at>now()-interval '30 days'
      ) AS classified GROUP BY reason
    ), late AS (
      SELECT count(*) AS late_orders FROM orders o
      WHERE o.checkout_mode='production' AND o.status IN ('paid','processing','failed')
        AND o.created_at>now()-interval '30 days'
        AND EXISTS (SELECT 1 FROM payments p WHERE p.order_id=o.id AND p.status='approved'
          AND p.refunded_cents=0 AND p.amount_cents=o.price_cents AND p.currency='BRL'
          AND p.created_at<=now()-interval '30 minutes')
        AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.order_id=o.id)
    ), errors AS (
      SELECT provider,count(*) FILTER (WHERE outcome='insufficient_balance' OR http_status=402) AS insufficient_balance,
        count(*) FILTER (WHERE outcome IN ('failed','insufficient_balance','uncertain')) AS failures,
        count(*) AS requests
      FROM provider_requests WHERE environment='production' AND started_at>=now()-interval '15 minutes' GROUP BY 1
    ), budget AS (
      SELECT COALESCE(sum(cost_cents) FILTER (WHERE reserved_at>=(date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')),0) AS daily_cents,
        COALESCE(sum(cost_cents),0) AS monthly_cents
      FROM vehicle_preview_reservations CROSS JOIN clock c WHERE budget_scope='v1' AND reserved_at>=c.month_start
    )
    SELECT jsonb_build_object(
      'generatedAt',c.instant,'monthStart',c.month_start,
      'plans',COALESCE((SELECT jsonb_agg(to_jsonb(p) ORDER BY p.plan) FROM plans p),'[]'::jsonb),
      'costs',COALESCE((SELECT jsonb_agg(to_jsonb(p) ORDER BY p.provider,p.plan) FROM costs p),'[]'::jsonb),
      'providers',COALESCE((SELECT jsonb_agg(to_jsonb(p) ORDER BY p.provider) FROM errors p),'[]'::jsonb),
      'reviewJobs',(SELECT review_jobs FROM review),
      'reviewReasons',COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.reason) FROM review_reasons r),'[]'::jsonb),'lateOrders',(SELECT late_orders FROM late),
      'dailyReservedCents',(SELECT daily_cents FROM budget),'monthlyReservedCents',(SELECT monthly_cents FROM budget)
    ) AS data FROM clock c
  `);
  if (!row?.data) throw new Error('OPERATIONS_SNAPSHOT_UNAVAILABLE');
  const cap = (value: string | undefined) => value && /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value)>0 ? Number(value) : null;
  return { ...(row.data as Record<string,unknown>), dailyLimitCents: cap(process.env.VEHICLE_PREVIEW_DAILY_LIMIT_CENTS), monthlyLimitCents: cap(process.env.VEHICLE_PREVIEW_MONTHLY_LIMIT_CENTS) };
}
