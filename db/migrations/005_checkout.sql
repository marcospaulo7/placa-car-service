ALTER TABLE orders ADD COLUMN checkout_url text;
ALTER TABLE orders ADD COLUMN checkout_request_hash text;
ALTER TABLE consultations ADD COLUMN owner_hash text;
ALTER TABLE orders ADD COLUMN owner_hash text;
