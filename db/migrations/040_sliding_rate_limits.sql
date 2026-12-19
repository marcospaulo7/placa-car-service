-- One bounded row per scope and subject. Economic calendar-day counters remain separate.
CREATE TABLE request_rate_sliding (
  scope text NOT NULL,
  subject_hash text NOT NULL,
  arrivals timestamptz[] NOT NULL CHECK (cardinality(arrivals) BETWEEN 1 AND 10000),
  updated_at timestamptz NOT NULL,
  PRIMARY KEY(scope, subject_hash)
);
CREATE INDEX request_rate_sliding_expiry_idx ON request_rate_sliding(updated_at);
