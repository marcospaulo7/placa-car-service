ALTER TABLE orders ADD COLUMN guest_commercial_report boolean NOT NULL DEFAULT false;
ALTER TABLE orders ADD CONSTRAINT guest_commercial_report_requires_provenance
 CHECK (NOT guest_commercial_report OR (guest_commercial_v1 AND product_code='provenance'));
