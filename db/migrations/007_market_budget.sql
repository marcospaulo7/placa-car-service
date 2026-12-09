INSERT INTO provider_budgets(scope,limit_cents,reserved_cents) VALUES('market-launch',0,0) ON CONFLICT DO NOTHING;
CREATE TABLE market_reservations(
 consultation_id uuid PRIMARY KEY REFERENCES consultations(id),
 cost_cents integer NOT NULL CHECK(cost_cents>0),
 status text NOT NULL CHECK(status IN ('reserved','charged','uncertain')),
 created_at timestamptz NOT NULL DEFAULT now()
);
