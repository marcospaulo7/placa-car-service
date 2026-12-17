import assert from 'node:assert/strict';
import test from 'node:test';
import { captureCommerceEvent, posthogConfiguration } from '../modules/observability/posthog.ts';

const env = {
  FEATURE_POSTHOG_ENABLED: 'true',
  POSTHOG_PROJECT_TOKEN: 'phc_fixturetoken123456789',
  POSTHOG_ID_SECRET: 'fixture-secret-with-thirty-two-bytes',
};

test('capture sends a sanitised event and a stable opaque key from an injected transport', async () => {
  const events: unknown[] = [];
  const mock: typeof fetch = async (url, init) => {
    assert.equal(String(url), 'https://us.i.posthog.com/i/v0/e/');
    events.push(JSON.parse(String(init?.body)));
    return new Response(null, { status: 204 });
  };
  for (let run = 0; run < 2; run++) {
    await captureCommerceEvent('provider_request_completed', {
      plan: 'free', costCents: 3, email: 'fixture@example.invalid', plate: 'ABC1D23', application: 'caller-controlled',
    }, 'server', 'placa-car-operacao', 'internal-operation-reference', { env, fetch: mock });
  }
  assert.equal(events.length, 2);
  assert.deepEqual(events[0], events[1]);
  const captured = JSON.stringify(events[0]);
  assert.doesNotMatch(captured, /fixture@example|ABC1D23|internal-operation-reference/);
  assert.doesNotMatch(captured, /caller-controlled/);
  assert.match(captured, /"application":"placa-car"/);
  assert.match(captured, /"\$geoip_disable":true/);
});

test('capture is opt-in and restricts ingestion hosts', () => {
  assert.equal(posthogConfiguration({ ...env, FEATURE_POSTHOG_ENABLED: 'false' }), undefined);
  assert.equal(posthogConfiguration({ ...env, POSTHOG_HOST: 'https://example.invalid' }), undefined);
  assert.ok(posthogConfiguration({ ...env, POSTHOG_HOST: 'https://eu.i.posthog.com' }));
});

test('capture absorbs an unavailable analytics transport', async () => {
  await assert.doesNotReject(captureCommerceEvent('authorization_denied', { endpoint: 'report' },
    'server', 'placa-car-operacao', undefined, {
      env, fetch: async () => { throw Error('Offline analytics fixture'); },
    }));
});
