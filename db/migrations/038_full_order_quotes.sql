CREATE TABLE commercial_full_order_quotes (
  order_id uuid PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
  placadata_groups text[] NOT NULL CHECK (cardinality(placadata_groups)>0),
  credpro_items text[] NOT NULL CHECK (cardinality(credpro_items)>0),
  placadata_cost_cents integer NOT NULL CHECK (placadata_cost_cents>0),
  credpro_cost_cents integer NOT NULL CHECK (credpro_cost_cents>0),
  created_at timestamptz NOT NULL DEFAULT now()
);
-- No UPDATE path: a quote is captured once before payment. Existing orders stay untouched.
ALTER TABLE orders DROP CONSTRAINT technical_order_composition_check;
ALTER TABLE orders ADD CONSTRAINT technical_order_composition_check CHECK (
  guest_technical_groups IS NULL OR (
    product_code IN ('technical','full') AND guest_email_access AND guest_provider_cost_cents IS NOT NULL
    AND cardinality(guest_technical_groups) BETWEEN 2 AND 4
    AND guest_technical_groups <@ ARRAY['placa','dados-basicos','ficha','historico-fipe']::text[]
  )
);
ALTER TABLE orders DROP CONSTRAINT guest_preview_receipt_compatible_checkout;
ALTER TABLE orders ADD CONSTRAINT guest_preview_receipt_compatible_checkout CHECK (
  (guest_preview_receipt_hash IS NULL AND guest_preview_receipt_day IS NULL)
  OR (
    (guest_commercial_v1 OR (product_code IN ('technical','full') AND guest_technical_groups IS NOT NULL))
    AND guest_preview_receipt_hash IS NOT NULL AND guest_preview_receipt_day IS NOT NULL
    AND guest_preview_receipt_hash ~ '^[a-f0-9]{64}$'
  )
);
