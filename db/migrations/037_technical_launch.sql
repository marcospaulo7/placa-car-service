-- Keep operator-defined prices and preserve any prior price revision.
INSERT INTO provider_pricing(provider,group_code,effective_from,unit_cost_cents,active)
SELECT 'placadata','ficha',statement_timestamp(),50,true
WHERE NOT EXISTS (
  SELECT 1 FROM provider_pricing WHERE provider='placadata' AND group_code='ficha'
)
ON CONFLICT DO NOTHING;

-- Runtime still checks the approved commercial price, provider quote, balance and worker.
UPDATE products SET active=true WHERE code='technical' AND price_cents=1290;
