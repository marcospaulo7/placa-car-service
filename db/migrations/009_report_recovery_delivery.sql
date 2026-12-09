ALTER TABLE reports ADD COLUMN recovery_token_hash text UNIQUE;
ALTER TABLE jobs ADD COLUMN delivery_started_at timestamptz;
