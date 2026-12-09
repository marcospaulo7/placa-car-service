CREATE TABLE provider_budgets (
  scope text PRIMARY KEY,
  limit_cents integer NOT NULL CHECK(limit_cents >= 0),
  reserved_cents integer NOT NULL DEFAULT 0 CHECK(reserved_cents >= 0 AND reserved_cents <= limit_cents)
);
INSERT INTO provider_budgets(scope,limit_cents) VALUES ('free-launch',1000);
CREATE TABLE provider_reservations (
  consultation_id uuid PRIMARY KEY REFERENCES consultations(id),
  scope text NOT NULL REFERENCES provider_budgets(scope),
  cost_cents integer NOT NULL CHECK(cost_cents >= 0),
  status text NOT NULL CHECK(status IN ('reserved','charged','uncertain','released')),
  created_at timestamptz NOT NULL DEFAULT now()
);
