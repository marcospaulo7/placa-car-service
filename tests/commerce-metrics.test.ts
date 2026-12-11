import assert from 'node:assert/strict';
import test from 'node:test';
import { metricsAuthorization, metricsDays } from '../modules/observability/metrics-auth.ts';
import { issuePreviewReceipt, verifyPreviewReceipt } from '../modules/observability/preview-attribution.ts';
import { summarizeCommerceMetrics } from '../modules/observability/commerce-summary.ts';

test('metrics allow only an exact bearer using a non-placeholder secret and bounded windows', () => {
  const secret = 'a'.repeat(32);
  assert.equal(metricsAuthorization('Bearer ' + secret, secret), 'allowed');
  assert.equal(metricsAuthorization('Bearer ' + secret + ' ', secret), 'denied');
  assert.equal(metricsAuthorization(null, secret), 'denied');
  assert.equal(metricsAuthorization(null, 'PLACEHOLDER_' + secret), 'disabled');
  assert.equal(metricsDays(null), 7);
  assert.equal(metricsDays('30'), 30);
  assert.equal(metricsDays('31'), null);
  assert.equal(metricsDays('01'), null);
});

test('preview attribution is scoped to the verified browser and normalized plate', t => {
  const previous = process.env.REQUEST_GUARD_SECRET;
  process.env.REQUEST_GUARD_SECRET = 'q'.repeat(32);
  t.after(() => {
    if (previous === undefined) delete process.env.REQUEST_GUARD_SECRET;
    else process.env.REQUEST_GUARD_SECRET = previous;
  });
  const issuedAt = Date.UTC(2026, 11, 10, 23, 45);
  const receipt = issuePreviewReceipt('ABC1D23', 'browser-a', issuedAt);
  assert.ok(receipt);
  assert.ok(!receipt.includes('ABC1D23') && !receipt.includes('browser-a'));
  const verified = verifyPreviewReceipt(receipt, 'ABC1D23', 'browser-a', issuedAt + 30 * 60 * 1000);
  assert.ok(verified);
  assert.match(verified.hash, /^[a-f0-9]{64}$/);
  assert.equal(verified.issuedDay, '2026-12-10');
  assert.equal(verifyPreviewReceipt(receipt, 'ABC1D24', 'browser-a', issuedAt), undefined);
  assert.equal(verifyPreviewReceipt(receipt, 'ABC1D23', 'browser-b', issuedAt), undefined);
  assert.equal(verifyPreviewReceipt(receipt + 'a', 'ABC1D23', 'browser-a', issuedAt), undefined);
  assert.equal(verifyPreviewReceipt(receipt, 'ABC1D23', 'browser-a', issuedAt + 24 * 60 * 60 * 1000), undefined);
});

test('metrics separate reserved preview spend from report costs and count cached identifications', () => {
  const today = '2026-12-11';
  const result = summarizeCommerceMetrics({
    today,
    since: today,
    monthStart: '2026-12-01',
    events: [
      { day: today, event: 'preview_identified', hits: 2, latency_samples: 2, latency_total_ms: 180 },
      { day: today, event: 'preview_cache_identified', hits: 1, latency_samples: 0, latency_total_ms: 0 },
      { day: today, event: 'preview_provider_failed', hits: 1, latency_samples: 1, latency_total_ms: 120 },
      { day: today, event: 'preview_turnstile_blocked', hits: 3, latency_samples: 0, latency_total_ms: 0 },
    ],
    previewCost: [{ day: '2026-12-10', calls: 4, cents: 12 }, { day: today, calls: 3, cents: 9 }],
    sales: [{ day: today, product: 'provenance', orders: 2, confirmed: 1, delivered: 1, revenue: 1290, provider_cost: 190 }],
    conversions: [{ day: today, confirmed: 1 }],
  });
  assert.equal(result.preview.requests, 7);
  assert.equal(result.preview.identified, 3);
  assert.equal(result.preview.cacheHitRate, 1 / 4);
  assert.equal(result.preview.averageProviderLatencyMs, 100);
  assert.equal(result.preview.cost.today.reservedCents, 9);
  assert.equal(result.preview.cost.monthToDate.reservedCents, 21);
  assert.equal(result.preview.conversionOfIdentifiedPreviews, 1 / 3);
  assert.equal(result.preview.reservedCentsPerConversion, 9);
  assert.equal(result.checkout.products[0].contributionBeforeFeesCents, 1100);
  assert.equal(result.checkout.contributionBeforeFeesAndAfterPreviewCents, 1091);
});
