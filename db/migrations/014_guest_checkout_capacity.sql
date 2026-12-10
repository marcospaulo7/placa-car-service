ALTER TABLE orders ADD COLUMN guest_provider_cost_cents integer CHECK (guest_provider_cost_cents > 0);
ALTER TABLE orders ADD COLUMN guest_checkout_expires_at timestamptz;
CREATE INDEX orders_guest_capacity_idx ON orders (guest_checkout_expires_at)
 WHERE guest_provider_cost_cents IS NOT NULL AND status IN ('pending', 'paid', 'processing');

CREATE TABLE guest_worker_heartbeat (
 singleton boolean PRIMARY KEY CHECK (singleton),
 checked_at timestamptz NOT NULL
);

-- The release flags and the worker heartbeat still gate creation of orders.
UPDATE products SET active=true WHERE code='basic';
