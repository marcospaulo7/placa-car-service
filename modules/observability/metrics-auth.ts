import { createHash, timingSafeEqual } from 'node:crypto';

export function metricsAuthorization(authorization: string | null, secret: string | undefined): 'disabled' | 'denied' | 'allowed' {
  if (!secret || Buffer.byteLength(secret) < 32 || /^PLACEHOLDER/i.test(secret)) return 'disabled';
  const expected = createHash('sha256').update('Bearer ' + secret).digest();
  const actual = createHash('sha256').update(authorization ?? '').digest();
  return timingSafeEqual(actual, expected) ? 'allowed' : 'denied';
}

export function metricsDays(value: string | null): number | null {
  if (value === null) return 7;
  if (!/^(?:[1-9]|[12][0-9]|30)$/.test(value)) return null;
  return Number(value);
}
