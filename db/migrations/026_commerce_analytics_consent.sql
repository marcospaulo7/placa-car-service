CREATE TABLE commerce_analytics_consents (
  subject_hash text PRIMARY KEY CHECK (subject_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz NOT NULL
);
CREATE INDEX commerce_analytics_expiry_idx ON commerce_analytics_consents(expires_at);

ALTER TABLE orders ADD COLUMN guest_analytics_id text
  CHECK (guest_analytics_id IS NULL OR guest_analytics_id ~ '^[0-9a-f]{64}$');
