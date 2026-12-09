ALTER TABLE orders
  ADD COLUMN checkout_mode text CHECK (checkout_mode IN ('sandbox', 'production'));
