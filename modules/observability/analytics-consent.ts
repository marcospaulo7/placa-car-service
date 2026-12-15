import { createHmac } from 'node:crypto';
import { database } from '../shared/db.ts';

export const analyticsCookieSeconds = 30 * 24 * 60 * 60;
const anonymousToken = /^[A-Za-z0-9_-]{43}$/;
export const analyticsIdPattern = /^[0-9a-f]{64}$/;

export function analyticsSessionId(raw: string | null | undefined, secret = process.env.POSTHOG_ID_SECRET) {
  if (!raw || !anonymousToken.test(raw) || !secret || Buffer.byteLength(secret) < 32 || /^PLACEHOLDER/i.test(secret)) return;
  return createHmac('sha256', secret).update('analytics-session-v1:' + raw).digest('hex');
}

export async function storeAnalyticsConsent(id: string, allowed: boolean) {
  const db = database();
  if (!allowed) {
    await db.query('DELETE FROM commerce_analytics_consents WHERE subject_hash=$1', [id]);
    return;
  }
  await db.query(
    `INSERT INTO commerce_analytics_consents(subject_hash, expires_at)
     VALUES($1,clock_timestamp()+($2::integer*interval '1 second'))
     ON CONFLICT(subject_hash) DO UPDATE SET expires_at=excluded.expires_at`,
    [id, analyticsCookieSeconds],
  );
}

export async function analyticsConsentActive(id: string) {
  if (!analyticsIdPattern.test(id)) return false;
  const { rowCount } = await database().query(
    'SELECT 1 FROM commerce_analytics_consents WHERE subject_hash=$1 AND expires_at > now()', [id],
  );
  return rowCount === 1;
}

export async function reportAnalyticsSubject(raw: string | null) {
  if (process.env.FEATURE_POSTHOG_ENABLED !== 'true') return;
  const id = analyticsSessionId(raw);
  try {
    if (id && await analyticsConsentActive(id)) return id;
  } catch {
    // A falta da preferência nunca impede a compra ou o acesso legítimo.
  }
}

export async function purgeExpiredAnalyticsConsents() {
  await database().query(`
    DELETE FROM commerce_analytics_consents WHERE subject_hash IN (
      SELECT subject_hash FROM commerce_analytics_consents WHERE expires_at<=clock_timestamp()
      ORDER BY expires_at LIMIT 500 FOR UPDATE SKIP LOCKED
    )
  `);
}
