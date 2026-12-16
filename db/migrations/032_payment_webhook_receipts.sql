CREATE TABLE payment_webhook_receipts (
  notification_hash text PRIMARY KEY CHECK (notification_hash ~ '^[0-9a-f]{64}$'),
  lease_token uuid NOT NULL,
  expires_at timestamptz NOT NULL,
  response_status smallint CHECK (response_status = 204)
);
CREATE INDEX payment_webhook_receipts_expiry_idx ON payment_webhook_receipts(expires_at);
