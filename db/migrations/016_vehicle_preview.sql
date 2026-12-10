CREATE TABLE vehicle_preview_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plate_hash text,
  cost_cents integer NOT NULL CHECK (cost_cents > 0),
  status text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved','identified','not_found','unavailable')),
  reserved_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL DEFAULT clock_timestamp() + interval '24 hours',
  vehicle jsonb CHECK (vehicle IS NULL OR status = 'identified')
);

CREATE INDEX vehicle_preview_daily_idx ON vehicle_preview_reservations(reserved_at);
CREATE INDEX vehicle_preview_plate_idx ON vehicle_preview_reservations(plate_hash,reserved_at DESC)
  WHERE plate_hash IS NOT NULL;
CREATE INDEX vehicle_preview_expiry_idx ON vehicle_preview_reservations(expires_at)
  WHERE plate_hash IS NOT NULL;
