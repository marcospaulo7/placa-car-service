CREATE TABLE commerce_daily_counters (
  day date NOT NULL,
  event text NOT NULL CHECK (event IN (
    'preview_identified', 'preview_not_found', 'preview_provider_failed',
    'preview_rate_limited', 'preview_turnstile_blocked', 'preview_budget_limited',
    'preview_disabled', 'preview_cache_identified', 'preview_cache_not_found',
    'preview_cache_unavailable', 'preview_invalid_request',
    'checkout_capacity_limited', 'checkout_rate_limited', 'checkout_provider_failed'
  )),
  hits bigint NOT NULL CHECK (hits > 0),
  latency_samples bigint NOT NULL DEFAULT 0 CHECK (latency_samples >= 0 AND latency_samples <= hits),
  latency_total_ms bigint NOT NULL DEFAULT 0 CHECK (latency_total_ms >= 0),
  PRIMARY KEY (day, event)
);
