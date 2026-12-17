import assert from 'node:assert/strict';
import test from 'node:test';
import { checkoutAttribution, sanitizeCommerceProperties } from '../modules/observability/analytics-schema.ts';

test('commerce analytics accepts only reviewed dimensions and never forwards identity fields', () => {
  const event = {
    plan: 'technical', durationMs: 150, revenueCents: 1290, plate: 'ABC1D23',
    email: 'fixture@example.invalid', url: '/request/ABC1D23', utmCampaign: 'approved_campaign',
  };
  const env = { POSTHOG_ALLOWED_UTM_CAMPAIGNS: 'approved_campaign' };
  assert.deepEqual(sanitizeCommerceProperties(event, 'browser', env), {
    plan: 'technical', durationMs: 150, utmCampaign: 'approved_campaign',
  });
  assert.deepEqual(sanitizeCommerceProperties(event, 'server', {}), {
    plan: 'technical', durationMs: 150, revenueCents: 1290,
  });
});

test('provider telemetry keeps the accounting dimensions without accepting references', () => {
  assert.deepEqual(sanitizeCommerceProperties({
    provider: 'apiplacas', endpoint: 'vehicle_identity', plan: 'free', environment: 'production',
    costCents: 3, httpStatus: 402, providerReference: 'must-not-leave', plateHash: 'must-not-leave',
  }, 'server'), {
    provider: 'apiplacas', endpoint: 'vehicle_identity', plan: 'free', environment: 'production',
    costCents: 3, httpStatus: 402,
  });
});

test('provider groups are server-only and leave unknown values out of the event', () => {
  const properties = { groups: ['placa', 'fixture@example.invalid', 'ficha', 'placa'], avoidedCostCents: 3 };
  assert.deepEqual(sanitizeCommerceProperties(properties, 'server'), {
    groups: ['ficha', 'placa'], avoidedCostCents: 3,
  });
  assert.deepEqual(sanitizeCommerceProperties(properties, 'browser'), {});
});

test('checkout attribution keeps two classified attributes, with financial attribution restricted to server events', () => {
  const attribution = checkoutAttribution({
    first: { category: 'fipe', field: 'fipe_history', plate: 'ABC1D23' },
    last: { category: 'dados_tecnicos', field: 'equipment', email: 'fixture@example.invalid' },
  });
  assert.deepEqual(attribution, { first_cta_field: 'fipe_history', last_cta_field: 'equipment' });
  assert.deepEqual(sanitizeCommerceProperties(attribution, 'server'), attribution);
  assert.deepEqual(sanitizeCommerceProperties(attribution, 'browser'), {});
  assert.equal(checkoutAttribution({
    first: { category: 'fipe', field: 'equipment' },
    last: { category: 'fipe', field: 'fixture@example.invalid' },
  }), undefined);
  assert.deepEqual(sanitizeCommerceProperties({ field: 'equipment', cta_source: 'locked_field' }, 'browser'),
    { field: 'equipment', cta_source: 'locked_field' });
});
