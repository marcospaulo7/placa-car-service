-- Reservas são mantidas mesmo quando o resultado da chamada é desconhecido.
CREATE TABLE history_charge_reservations (
  job_id uuid PRIMARY KEY REFERENCES jobs(id),
  cost_cents integer NOT NULL CHECK (cost_cents > 0),
  reserved_at timestamptz NOT NULL DEFAULT now()
);
