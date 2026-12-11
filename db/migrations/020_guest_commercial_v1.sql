ALTER TABLE orders ADD COLUMN guest_commercial_v1 boolean NOT NULL DEFAULT false;
ALTER TABLE orders ADD COLUMN guest_preview_receipt_hash text;
ALTER TABLE orders ADD COLUMN guest_preview_receipt_day date;

ALTER TABLE orders ADD CONSTRAINT guest_commercial_v1_requires_verified_email
 CHECK (NOT guest_commercial_v1 OR guest_email_access);
ALTER TABLE orders ADD CONSTRAINT guest_preview_receipt_requires_commercial_v1
 CHECK ((guest_preview_receipt_hash IS NULL AND guest_preview_receipt_day IS NULL) OR
   (guest_commercial_v1 AND guest_preview_receipt_hash IS NOT NULL AND guest_preview_receipt_day IS NOT NULL
    AND guest_preview_receipt_hash ~ '^[a-f0-9]{64}$'));

CREATE INDEX orders_guest_commercial_v1_idx ON orders (created_at)
 WHERE guest_commercial_v1;

CREATE INDEX orders_guest_preview_receipt_day_idx ON orders (guest_preview_receipt_day)
 WHERE guest_commercial_v1 AND guest_preview_receipt_day IS NOT NULL;
