ALTER TABLE vehicle_preview_reservations
  ADD COLUMN provider_code text NOT NULL DEFAULT 'placadata',
  ADD COLUMN budget_scope text NOT NULL DEFAULT 'legacy' CHECK (budget_scope IN ('legacy','v1'));

CREATE INDEX vehicle_preview_provider_usage_idx ON vehicle_preview_reservations(budget_scope, reserved_at);

CREATE TABLE vehicle_preview_turnstile_tokens (
  token_hash text PRIMARY KEY,
  expires_at timestamptz NOT NULL DEFAULT clock_timestamp() + interval '6 minutes'
);

CREATE INDEX vehicle_preview_turnstile_tokens_expiry_idx ON vehicle_preview_turnstile_tokens(expires_at);
