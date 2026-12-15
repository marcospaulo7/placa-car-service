import assert from 'node:assert/strict';
import test from 'node:test';
import { sanitizeCommerceProperties } from '../modules/observability/analytics-schema.ts';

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
