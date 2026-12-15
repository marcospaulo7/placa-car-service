-- psql with an authenticated read-only role. Outputs are aggregated and use UTC.
BEGIN READ ONLY;
SET LOCAL TIME ZONE 'UTC';
SET LOCAL statement_timeout = '5s';

-- Provider dashboard. Confirmed totals require explicit billing evidence.
SELECT start_day, provider, plan, environment, requests, successful, failed, charged, uncertain, estimated_cents,
       confirmed_cents, reserved_cents, uncertain_cents, insufficient_balance, throttled, latency_p95_ms
FROM (
  SELECT started_at::date AS start_day, provider, plan, environment,
         count(*) AS requests,
         count(*) FILTER (WHERE outcome IN ('succeeded','not_found')) AS successful,
         count(*) FILTER (WHERE outcome IN ('failed','insufficient_balance','uncertain')) AS failed,
         count(*) FILTER (WHERE charge_state IN ('confirmed','refunded') AND confirmed_cost_cents>0) AS charged,
         count(*) FILTER (WHERE charge_state='uncertain') AS uncertain,
         sum(estimated_cost_cents) AS estimated_cents,
         sum(estimated_cost_cents) FILTER (WHERE charge_state='reserved') AS reserved_cents,
         sum(confirmed_cost_cents) FILTER (WHERE charge_state='confirmed') AS confirmed_cents,
         sum(estimated_cost_cents) FILTER (WHERE charge_state='uncertain') AS uncertain_cents,
         count(*) FILTER (WHERE http_status=402 OR outcome='insufficient_balance') AS insufficient_balance,
         count(*) FILTER (WHERE http_status=429) AS throttled,
         percentile_cont(.95) WITHIN GROUP (ORDER BY duration_ms) AS latency_p95_ms
  FROM provider_requests WHERE started_at>=now()-interval '30 days'
  GROUP BY 1,2,3,4
) snapshot ORDER BY start_day DESC, provider, plan, environment;

-- Per-group volumes are non-additive. A call may request multiple groups.
SELECT r.started_at::date AS request_day,r.provider,provider_group,count(*) AS requests,
       count(*) FILTER (WHERE r.outcome IN ('succeeded','not_found')) AS successful,
       count(*) FILTER (WHERE r.outcome IN ('failed','insufficient_balance','uncertain')) AS failed
FROM provider_requests r CROSS JOIN LATERAL unnest(r.groups) AS g(provider_group)
WHERE r.environment='production' AND r.started_at>=now()-interval '30 days'
GROUP BY 1,2,3 ORDER BY 1 DESC,2,3;

-- Payments by plan. Settlement fees require verified Mercado Pago records.
SELECT p.created_at::date AS payment_day, o.product_code, count(*) AS payments,
       sum(p.amount_cents) AS gross_cents, sum(p.refunded_cents) AS refund_cents,
       sum(p.amount_cents-p.refunded_cents) AS before_fees_cents
FROM payments p JOIN orders o ON o.id=p.order_id
WHERE p.created_at>=now()-interval '30 days' AND p.status IN ('approved','refunded','charged_back')
GROUP BY 1,2 ORDER BY 1 DESC,2;

-- Contribution estimate by plan, before verified settlement fees.
WITH payment_net AS (
  SELECT o.product_code, sum(p.amount_cents-p.refunded_cents) AS revenue_cents
  FROM payments p JOIN orders o ON o.id=p.order_id
  WHERE p.status IN ('approved','refunded','charged_back')
    AND p.created_at>=date_trunc('month',now())
  GROUP BY 1
), component_cost AS (
  SELECT plan, sum(COALESCE(confirmed_cost_cents,estimated_cost_cents))
    FILTER (WHERE charge_state<>'not_charged') AS ledger_exposure_cents
  FROM provider_requests
  WHERE environment='production' AND plan IN ('technical','full') AND started_at>=date_trunc('month',now())
  GROUP BY 1
)
SELECT COALESCE(payment_net.product_code,component_cost.plan) AS plan,
       COALESCE(revenue_cents,0) AS net_revenue_before_fees_cents,
       COALESCE(ledger_exposure_cents,0) AS recorded_provider_exposure_cents,
       COALESCE(revenue_cents,0)-COALESCE(ledger_exposure_cents,0) AS estimated_contribution_before_fees_cents
FROM payment_net FULL JOIN component_cost ON payment_net.product_code=component_cost.plan
WHERE COALESCE(payment_net.product_code,component_cost.plan) IN ('technical','full');

-- Balance and movements registered with verified evidence.
SELECT observed_at::date AS observation_day, provider, event, count(*) AS records,
       sum(value_cents) FILTER (WHERE event IN ('credit_recorded','refund_recorded')) AS movement_cents
FROM provider_balance_ledger WHERE observed_at>=now()-interval '30 days'
GROUP BY 1,2,3 ORDER BY 1 DESC,2,3;

SELECT DISTINCT ON (provider) provider, value_cents AS observed_balance_cents, observed_at
FROM provider_balance_ledger WHERE event='balance_observed'
ORDER BY provider, observed_at DESC;

-- Count only funded orders that have exceeded the delivery SLA.
SELECT o.product_code, count(*) AS late_undelivered
FROM orders o JOIN payments p ON p.order_id=o.id
LEFT JOIN reports r ON r.order_id=o.id
WHERE p.status='approved' AND p.refunded_cents=0 AND p.amount_cents=o.price_cents
  AND o.status IN ('paid','processing') AND r.id IS NULL
  AND p.created_at BETWEEN now()-interval '30 days' AND now()-interval '30 minutes'
GROUP BY 1;

-- Authoritative UTC budget consumption. Compare with configured cents and call ceilings.
SELECT count(*) FILTER (WHERE reserved_at>=date_trunc('day',now())) AS daily_calls,
       COALESCE(sum(cost_cents) FILTER (WHERE reserved_at>=date_trunc('day',now())),0) AS daily_cents,
       count(*) AS monthly_calls, COALESCE(sum(cost_cents),0) AS monthly_cents
FROM vehicle_preview_reservations WHERE budget_scope='v1' AND reserved_at>=date_trunc('month',now());

SELECT day, sum(hits) FILTER (WHERE event IN ('preview_cache_identified','preview_cache_not_found')) AS cache_hits,
       sum(hits) FILTER (WHERE event='preview_rate_limited') AS rate_limited,
       sum(hits) FILTER (WHERE event='preview_turnstile_blocked') AS turnstile_blocked,
       sum(hits) FILTER (WHERE event='preview_budget_limited') AS budget_blocked
FROM commerce_daily_counters WHERE day>=current_date-30 GROUP BY 1 ORDER BY 1 DESC;

SELECT 'identity' AS category, count(*) FILTER (WHERE expires_at>now()) AS valid, count(*) FILTER (WHERE expires_at<=now()) AS expired FROM vehicles
UNION ALL SELECT 'catalog', count(*) FILTER (WHERE expires_at>now()), count(*) FILTER (WHERE expires_at<=now()) FROM vehicle_catalog
UNION ALL SELECT 'provenance', count(*) FILTER (WHERE expires_at>now()), count(*) FILTER (WHERE expires_at<=now()) FROM vehicle_provenance
UNION ALL SELECT 'fipe', count(*) FILTER (WHERE expires_at>now()), count(*) FILTER (WHERE expires_at<=now()) FROM vehicle_fipe_history;
ROLLBACK;
