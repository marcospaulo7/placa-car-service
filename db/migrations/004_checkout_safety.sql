ALTER TABLE orders ADD COLUMN checkout_key_hash text UNIQUE;
ALTER TABLE orders ADD COLUMN checkout_preference_id text UNIQUE;
ALTER TABLE orders ADD COLUMN checkout_state text NOT NULL DEFAULT 'unstarted' CHECK(checkout_state IN ('unstarted','creating','created','uncertain'));
CREATE INDEX jobs_lease_idx ON jobs(lease_until) WHERE status='processing';
CREATE TABLE payment_review (provider_id text PRIMARY KEY, order_id uuid NOT NULL REFERENCES orders(id), reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
