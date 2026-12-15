-- Run with psql and an authenticated read-only role. Supply numeric variables
-- daily_cents, daily_calls, monthly_cents and monthly_calls matching production configuration.
BEGIN READ ONLY;
SET LOCAL TIME ZONE 'UTC';
SET LOCAL statement_timeout='5s';

WITH budget AS (
  SELECT count(*) FILTER (WHERE reserved_at>=date_trunc('day',now())) AS calls_today,
         COALESCE(sum(cost_cents) FILTER (WHERE reserved_at>=date_trunc('day',now())),0) AS cents_today,
         count(*) AS calls_month,COALESCE(sum(cost_cents),0) AS cents_month
  FROM vehicle_preview_reservations
  WHERE budget_scope='v1' AND reserved_at>=date_trunc('month',now())
), windows AS (
  SELECT provider,count(*) AS requests,
         count(*) FILTER (WHERE outcome IN ('failed','insufficient_balance','uncertain')) AS failures,
         count(*) FILTER (WHERE outcome='insufficient_balance' OR http_status=402) AS balance_failures
  FROM provider_requests
  WHERE environment='production' AND started_at>=now()-interval '15 minutes'
  GROUP BY provider
), undelivered AS (
  SELECT count(*) AS late
  FROM orders o
  WHERE o.checkout_mode='production' AND o.status IN ('paid','processing')
    AND EXISTS (SELECT 1 FROM payments p WHERE p.order_id=o.id AND p.status='approved'
      AND p.refunded_cents=0 AND p.amount_cents=o.price_cents
      AND p.created_at BETWEEN now()-interval '30 days' AND now()-interval '30 minutes')
    AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.order_id=o.id)
)
SELECT signal,amount,threshold
FROM budget CROSS JOIN LATERAL (VALUES
  ('free_daily_calls',calls_today,:'daily_calls'::numeric*.8),
  ('free_daily_cents',cents_today,:'daily_cents'::numeric*.8),
  ('free_monthly_calls',calls_month,:'monthly_calls'::numeric*.8),
  ('free_monthly_cents',cents_month,:'monthly_cents'::numeric*.8)
) counters(signal,amount,threshold)
WHERE threshold>0 AND amount>=threshold
UNION ALL SELECT provider||'_insufficient_balance',balance_failures,1 FROM windows WHERE balance_failures>0
UNION ALL SELECT provider||'_failure_rate',failures,requests*.2 FROM windows WHERE requests>=10 AND failures>=requests*.2
UNION ALL SELECT 'late_undelivered',late,1 FROM undelivered WHERE late>0;
ROLLBACK;
