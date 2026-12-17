CREATE TABLE vehicle_preview_release_evidence (
  provider text PRIMARY KEY CHECK (provider='placadata'),
  operation_id uuid NOT NULL REFERENCES provider_requests(operation_id),
  plate_hash text NOT NULL CHECK (plate_hash ~ '^[0-9a-f]{64}$'),
  cache_confirmed_at timestamptz
);
