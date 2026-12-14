CREATE TABLE placadata_balance_observation (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  observed_at timestamptz NOT NULL,
  balance_cents integer CHECK (balance_cents >= 0),
  estimated_cost_cents integer CHECK (estimated_cost_cents >= 0)
);
