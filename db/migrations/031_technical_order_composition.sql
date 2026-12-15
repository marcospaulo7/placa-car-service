ALTER TABLE orders ADD COLUMN guest_technical_groups text[];
ALTER TABLE orders ADD CONSTRAINT technical_order_composition_check CHECK (
  guest_technical_groups IS NULL OR (
    product_code = 'technical' AND guest_email_access AND guest_provider_cost_cents IS NOT NULL
    AND cardinality(guest_technical_groups) BETWEEN 2 AND 4
    AND guest_technical_groups <@ ARRAY['placa','dados-basicos','ficha','historico-fipe']::text[]
  )
);
ALTER TABLE orders DROP CONSTRAINT guest_preview_receipt_requires_commercial_v1;
ALTER TABLE orders ADD CONSTRAINT guest_preview_receipt_compatible_checkout CHECK (
  (guest_preview_receipt_hash IS NULL AND guest_preview_receipt_day IS NULL)
  OR (
    (guest_commercial_v1 OR (product_code = 'technical' AND guest_technical_groups IS NOT NULL))
    AND guest_preview_receipt_hash IS NOT NULL AND guest_preview_receipt_day IS NOT NULL
    AND guest_preview_receipt_hash ~ '^[a-f0-9]{64}$'
  )
);
