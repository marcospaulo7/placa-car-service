CREATE TABLE email_auth_challenges (
  email_hash text PRIMARY KEY,
  challenge_id uuid NOT NULL UNIQUE,
  code_hash text NOT NULL,
  issued_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  failed_attempts smallint NOT NULL DEFAULT 0 CHECK (failed_attempts BETWEEN 0 AND 5),
  consumed_at timestamptz,
  CHECK (expires_at > issued_at)
);

CREATE INDEX email_auth_challenges_expiry_idx ON email_auth_challenges(expires_at);

CREATE TABLE email_auth_sessions (
  session_hash text PRIMARY KEY,
  email text NOT NULL,
  expires_at timestamptz NOT NULL
);

CREATE INDEX email_auth_sessions_expiry_idx ON email_auth_sessions(expires_at);
