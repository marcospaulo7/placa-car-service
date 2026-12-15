-- Sandbox discovery metadata only. Never read these tables from commercial flows.
CREATE TABLE credpro_sandbox_runs (
 run_key text PRIMARY KEY,
 catalog jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE credpro_sandbox_cases (
 run_key text NOT NULL REFERENCES credpro_sandbox_runs(run_key),
 item text NOT NULL,
 fixture text NOT NULL CHECK (fixture IN ('positive','negative')),
 state text NOT NULL CHECK (state IN ('starting','polling','done','review')),
 research_id bigint CHECK (research_id > 0 AND research_id <= 9007199254740991),
 poll_attempts integer NOT NULL DEFAULT 0 CHECK (poll_attempts BETWEEN 0 AND 24),
 result jsonb,
 started_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (run_key,item,fixture),
 CHECK (state <> 'polling' OR research_id IS NOT NULL)
);
