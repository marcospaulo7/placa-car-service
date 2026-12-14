CREATE TABLE provider_requests (
  operation_id uuid PRIMARY KEY,
  provider text NOT NULL CHECK (provider IN ('placadata','api_placas','credpro')),
  endpoint text NOT NULL CHECK (endpoint ~ '^[a-z][a-z0-9_-]{0,63}$'),
  groups text[] NOT NULL CHECK (cardinality(groups) <= 20),
  plan text NOT NULL CHECK (plan IN ('free','basic','technical','provenance','complete','full')),
  environment text NOT NULL CHECK (environment IN ('production','sandbox')),
  outcome text NOT NULL DEFAULT 'reserved' CHECK (outcome IN ('reserved','succeeded','not_found','insufficient_balance','failed','uncertain')),
  charge_state text NOT NULL DEFAULT 'reserved' CHECK (charge_state IN ('reserved','estimated','confirmed','not_charged','uncertain','refunded')),
  http_status smallint CHECK (http_status BETWEEN 100 AND 599),
  duration_ms integer CHECK (duration_ms >= 0),
  estimated_cost_cents integer NOT NULL CHECK (estimated_cost_cents >= 0),
  confirmed_cost_cents integer CHECK (confirmed_cost_cents >= 0),
  started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  finished_at timestamptz,
  CHECK (outcome <> 'reserved' OR finished_at IS NULL),
  CHECK ((charge_state = 'confirmed') = (confirmed_cost_cents IS NOT NULL) OR charge_state = 'refunded'),
  CHECK (environment <> 'sandbox' OR (estimated_cost_cents = 0 AND COALESCE(confirmed_cost_cents, 0) = 0))
);
CREATE INDEX provider_requests_accounting_idx ON provider_requests(provider, plan, environment, started_at);

CREATE TABLE provider_balance_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL CHECK (provider IN ('placadata','api_placas','credpro')),
  event text NOT NULL CHECK (event IN ('balance_observed','credit_recorded','charge_reconciled','refund_recorded')),
  reference text NOT NULL CHECK (reference ~ '^[a-zA-Z0-9_-]{1,128}$'),
  value_cents integer NOT NULL CHECK (value_cents >= 0),
  operation_id uuid REFERENCES provider_requests(operation_id),
  observed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (provider, event, reference)
);
CREATE INDEX provider_balance_ledger_latest_idx ON provider_balance_ledger(provider, event, observed_at DESC);
