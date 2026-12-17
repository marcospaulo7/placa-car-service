-- The basic group was reconciled at 10 cents in the initial Placadata pilot.
-- Preserve any price or deactivation already recorded by the operator.
INSERT INTO provider_pricing(provider,group_code,effective_from,unit_cost_cents,active)
SELECT 'placadata','placa','2026-12-11T00:00:00Z',10,true
WHERE NOT EXISTS (
  SELECT 1 FROM provider_pricing WHERE provider='placadata' AND group_code='placa'
)
ON CONFLICT DO NOTHING;
