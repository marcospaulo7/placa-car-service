INSERT INTO products(code, price_cents) VALUES ('basic', 190) ON CONFLICT (code) DO NOTHING;
ALTER TABLE orders ALTER COLUMN email DROP NOT NULL;
ALTER TABLE orders ADD COLUMN guest_access_hash text UNIQUE;
ALTER TABLE orders ADD COLUMN upgrade_from uuid REFERENCES orders(id) UNIQUE;
ALTER TABLE orders ADD CONSTRAINT order_access_required CHECK (email IS NOT NULL OR guest_access_hash IS NOT NULL);
CREATE INDEX orders_guest_history_idx ON orders(owner_hash, created_at DESC) WHERE guest_access_hash IS NOT NULL;
