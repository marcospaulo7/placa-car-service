CREATE TABLE provider_pricing (
  provider text NOT NULL CHECK (provider IN ('placadata','api_placas','credpro')),
  group_code text NOT NULL CHECK (group_code ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
  effective_from timestamptz NOT NULL,
  unit_cost_cents integer NOT NULL CHECK (unit_cost_cents >= 0),
  active boolean NOT NULL,
  PRIMARY KEY (provider, group_code, effective_from)
);

ALTER TABLE provider_requests ADD COLUMN order_id uuid REFERENCES orders(id);
ALTER TABLE provider_requests ADD COLUMN financial_updated_at timestamptz;
ALTER TABLE provider_requests ADD COLUMN financial_effective_at timestamptz;
ALTER TABLE provider_requests ADD COLUMN accounted_cost_cents integer GENERATED ALWAYS AS (
  CASE charge_state
    WHEN 'estimated' THEN estimated_cost_cents
    WHEN 'confirmed' THEN confirmed_cost_cents
    WHEN 'not_charged' THEN 0
    WHEN 'refunded' THEN 0
    ELSE NULL
  END
) STORED;
CREATE INDEX provider_requests_order_idx ON provider_requests(order_id, provider) WHERE order_id IS NOT NULL;

CREATE TABLE provider_request_items (
  operation_id uuid NOT NULL REFERENCES provider_requests(operation_id),
  group_code text NOT NULL CHECK (group_code ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
  unit_cost_cents integer NOT NULL CHECK (unit_cost_cents >= 0),
  pricing_effective_from timestamptz NOT NULL,
  PRIMARY KEY(operation_id, group_code)
);

CREATE TABLE provider_balance_movements (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  provider text NOT NULL CHECK (provider IN ('placadata','api_placas','credpro')),
  kind text NOT NULL CHECK (kind IN ('opening_balance','reconciliation','credit','adjustment','refund')),
  reference text NOT NULL CHECK (reference ~ '^[A-Za-z0-9_-]{1,128}$'),
  amount_cents integer NOT NULL,
  effective_at timestamptz NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(provider, reference),
  CHECK (
    (kind IN ('opening_balance','reconciliation') AND amount_cents >= 0) OR
    (kind IN ('credit','refund') AND amount_cents > 0) OR
    (kind='adjustment' AND amount_cents <> 0)
  )
);
CREATE INDEX provider_balance_movements_effective_idx ON provider_balance_movements(provider, effective_at DESC, id DESC);
ALTER TABLE provider_reservations ADD COLUMN provider_code text CHECK (provider_code IN ('placadata','api_placas','credpro'));
ALTER TABLE placadata_balance_observation ADD COLUMN covered_by_package boolean;
