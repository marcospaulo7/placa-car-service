CREATE TABLE request_idempotency (
 scope text NOT NULL, key_hash text NOT NULL, request_hash text NOT NULL,
 consultation_id uuid REFERENCES consultations(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(scope,key_hash)
);
CREATE TABLE request_rate_windows (
 scope text NOT NULL, subject_hash text NOT NULL, window_start timestamptz NOT NULL,
 hits integer NOT NULL CHECK(hits > 0),
 PRIMARY KEY(scope,subject_hash,window_start)
);
CREATE INDEX request_rate_expiry_idx ON request_rate_windows(window_start);
