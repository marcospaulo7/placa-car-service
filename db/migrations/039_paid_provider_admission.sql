-- Share paid-provider capacity between the legacy and component workers.
-- NULL preserves historical reservations; active unclassified legacy jobs count conservatively.
ALTER TABLE history_charge_reservations ADD COLUMN provider text
  CHECK (provider IN ('placadata','credpro'));
