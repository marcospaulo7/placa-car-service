import { database } from '../shared/db';

type PreviewOutcome = 'identified' | 'not_found' | 'provider_failed' | 'rate_limited' |
  'turnstile_blocked' | 'budget_limited' | 'disabled' | 'cache_identified' | 'cache_not_found' |
  'cache_unavailable' | 'invalid_request';
type CheckoutOutcome = 'capacity_limited' | 'rate_limited' | 'provider_failed';

async function recordEvent(event: `preview_${PreviewOutcome}` | `checkout_${CheckoutOutcome}`, durationMs?: number) {
  const measured = typeof durationMs === 'number' && Number.isFinite(durationMs) && durationMs >= 0;
  const duration = measured ? Math.min(Math.round(durationMs), 120_000) : 0;
  try {
    await database().query(
      `INSERT INTO commerce_daily_counters(day, event, hits, latency_samples, latency_total_ms)
       VALUES ((clock_timestamp() AT TIME ZONE 'UTC')::date, $1, 1, $2, $3)
       ON CONFLICT (day,event) DO UPDATE SET hits=commerce_daily_counters.hits+1,
         latency_samples=commerce_daily_counters.latency_samples+excluded.latency_samples,
         latency_total_ms=commerce_daily_counters.latency_total_ms+excluded.latency_total_ms`,
      [event, measured ? 1 : 0, duration],
    );
  } catch {
    // Metrics must preserve the original response when storage is unavailable.
    console.warn('COMMERCE_METRIC_WRITE_FAILED');
  }
}

export function recordPreviewOutcome(outcome: PreviewOutcome, durationMs?: number) {
  return recordEvent(`preview_${outcome}`, durationMs);
}

export function recordCheckoutOutcome(outcome: CheckoutOutcome) {
  return recordEvent(`checkout_${outcome}`);
}
