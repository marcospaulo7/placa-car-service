ALTER TABLE vehicles ADD COLUMN mapping_version integer NOT NULL DEFAULT 1 CHECK (mapping_version > 0);
ALTER TABLE vehicles ADD COLUMN data_status text NOT NULL DEFAULT 'available' CHECK (data_status='available');

ALTER TABLE vehicle_catalog ADD COLUMN mapping_version integer NOT NULL DEFAULT 1 CHECK (mapping_version > 0);
ALTER TABLE vehicle_catalog ADD COLUMN data_status text NOT NULL DEFAULT 'available' CHECK (data_status='available');
ALTER TABLE vehicle_catalog ADD COLUMN updated_at timestamptz;
UPDATE vehicle_catalog SET updated_at=fetched_at;
ALTER TABLE vehicle_catalog ALTER COLUMN updated_at SET DEFAULT clock_timestamp();
ALTER TABLE vehicle_catalog ALTER COLUMN updated_at SET NOT NULL;

ALTER TABLE vehicle_provenance ADD COLUMN mapping_version integer NOT NULL DEFAULT 1 CHECK (mapping_version > 0);
ALTER TABLE vehicle_provenance ADD COLUMN updated_at timestamptz;
UPDATE vehicle_provenance SET updated_at=fetched_at;
ALTER TABLE vehicle_provenance ALTER COLUMN updated_at SET DEFAULT clock_timestamp();
ALTER TABLE vehicle_provenance ALTER COLUMN updated_at SET NOT NULL;

ALTER TABLE vehicle_fipe_history ADD COLUMN mapping_version integer NOT NULL DEFAULT 1 CHECK (mapping_version > 0);
ALTER TABLE vehicle_fipe_history ADD COLUMN data_status text NOT NULL DEFAULT 'available' CHECK (data_status='available');
ALTER TABLE vehicle_fipe_history ADD COLUMN updated_at timestamptz;
UPDATE vehicle_fipe_history SET updated_at=fetched_at;
ALTER TABLE vehicle_fipe_history ALTER COLUMN updated_at SET DEFAULT clock_timestamp();
ALTER TABLE vehicle_fipe_history ALTER COLUMN updated_at SET NOT NULL;
