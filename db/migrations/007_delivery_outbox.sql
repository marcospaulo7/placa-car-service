ALTER TABLE jobs ADD COLUMN delivery_nonce text;
ALTER TABLE jobs ADD COLUMN delivery_generation integer NOT NULL DEFAULT 0;
