BEGIN;
INSERT INTO products(code, price_cents, active) VALUES
  ('technical', 1290, false),
  ('full', 3990, false)
ON CONFLICT (code) DO NOTHING;
COMMIT;
