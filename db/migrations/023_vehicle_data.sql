CREATE TABLE vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plate text NOT NULL CHECK (plate ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'),
  source_provider text NOT NULL CHECK (source_provider IN ('placadata','api_placas','credpro')),
  make text NOT NULL CHECK (length(make) BETWEEN 1 AND 120),
  model text NOT NULL CHECK (length(model) BETWEEN 1 AND 160),
  trim text CHECK (length(trim) BETWEEN 1 AND 160),
  manufacture_year smallint CHECK (manufacture_year BETWEEN 1886 AND 2200),
  model_year smallint NOT NULL CHECK (model_year BETWEEN 1886 AND 2200),
  color text CHECK (length(color) BETWEEN 1 AND 80),
  fuel_type text CHECK (length(fuel_type) BETWEEN 1 AND 80),
  vehicle_type text CHECK (length(vehicle_type) BETWEEN 1 AND 80),
  fetched_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL CHECK (expires_at > fetched_at),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (plate, source_provider)
);
CREATE INDEX vehicles_expires_at_idx ON vehicles(expires_at);

CREATE TABLE vehicle_catalog (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_provider text NOT NULL CHECK (source_provider IN ('placadata','api_placas','credpro')),
  exact_model_key text NOT NULL CHECK (length(exact_model_key) BETWEEN 1 AND 128),
  make text NOT NULL CHECK (length(make) BETWEEN 1 AND 120),
  model text NOT NULL CHECK (length(model) BETWEEN 1 AND 160),
  trim text NOT NULL CHECK (length(trim) BETWEEN 1 AND 160),
  model_year smallint NOT NULL CHECK (model_year BETWEEN 1886 AND 2200),
  fipe_code text CHECK (fipe_code ~ '^[0-9]{6}-[0-9]$'),
  technical jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(technical) = 'object'),
  fetched_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL CHECK (expires_at > fetched_at),
  UNIQUE (source_provider, exact_model_key)
);
CREATE INDEX vehicle_catalog_expires_at_idx ON vehicle_catalog(expires_at);

CREATE TABLE vehicle_provenance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plate text NOT NULL CHECK (plate ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'),
  source_provider text NOT NULL CHECK (source_provider IN ('placadata','credpro')),
  category text NOT NULL CHECK (category IN ('auction','accident','theft','recall','lien','judicial_restriction','administrative_restriction')),
  status text NOT NULL CHECK (status IN ('found','not_found','unavailable','not_covered','temporary_error')),
  external_search_id text CHECK (external_search_id ~ '^[a-zA-Z0-9_-]{1,128}$'),
  occurrence_count integer CHECK (occurrence_count >= 0),
  fetched_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL CHECK (expires_at > fetched_at),
  UNIQUE (plate, source_provider, category),
  CHECK (occurrence_count IS NULL OR (status = 'found' AND occurrence_count > 0) OR (status = 'not_found' AND occurrence_count = 0))
);
CREATE INDEX vehicle_provenance_expires_at_idx ON vehicle_provenance(expires_at);

CREATE TABLE vehicle_fipe_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_provider text NOT NULL CHECK (source_provider IN ('placadata','api_placas','credpro')),
  fipe_code text NOT NULL CHECK (fipe_code ~ '^[0-9]{6}-[0-9]$'),
  competence date NOT NULL CHECK (extract(day FROM competence) = 1),
  price_cents integer NOT NULL CHECK (price_cents > 0),
  change_basis_points integer,
  match_quality text NOT NULL CHECK (match_quality IN ('exact','family')),
  fetched_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL CHECK (expires_at > fetched_at),
  UNIQUE (source_provider, fipe_code, competence)
);
CREATE INDEX vehicle_fipe_history_expires_at_idx ON vehicle_fipe_history(expires_at);
