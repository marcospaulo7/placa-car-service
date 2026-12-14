CREATE TABLE commercial_report_components (
  operation_id uuid PRIMARY KEY REFERENCES provider_requests(operation_id),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('placadata', 'credpro')),
  state text NOT NULL DEFAULT 'queued'
    CHECK (state IN ('queued', 'creating', 'awaiting_result', 'polling', 'ready', 'failed', 'uncertain')),
  external_reference text CHECK (external_reference ~ '^[a-zA-Z0-9_-]{1,128}$'),
  attempts smallint NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 9),
  available_at timestamptz NOT NULL DEFAULT now(),
  lease_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  result jsonb,
  UNIQUE(order_id, provider),
  UNIQUE(provider, external_reference),
  CHECK ((state IN ('creating','polling')) = (lease_until IS NOT NULL)),
  CHECK (state NOT IN ('awaiting_result','polling') OR (provider = 'credpro' AND external_reference IS NOT NULL)),
  CHECK ((state = 'ready') = (result IS NOT NULL))
);
CREATE INDEX commercial_report_components_claim_idx
  ON commercial_report_components(available_at, operation_id)
  WHERE state IN ('queued','awaiting_result','polling');
