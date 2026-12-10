import { database } from '../shared/db';
import { requestDigest } from '../shared/request-guards';
import { resolveEmailProvider } from '../notifications/infrastructure/provider-registry';

const sessionFormat = /^[A-Za-z0-9_-]{43}$/;
export const EMAIL_SESSION_SECONDS = 12 * 60 * 60;

export function emailAuthSecret(): string | undefined {
  const secret = process.env.EMAIL_AUTH_SECRET?.trim();
  if (!secret || /^PLACEHOLDER/i.test(secret) || Buffer.byteLength(secret) < 32) return;
  return secret;
}

export function emailAuthConfigured(): boolean {
  if (process.env.EMAIL_AUTH_ENABLED !== 'true' || !emailAuthSecret()) return false;
  try {
    resolveEmailProvider();
    return true;
  } catch {
    return false;
  }
}

export function emailSessionHash(raw: string | null | undefined): string | undefined {
  if (raw && sessionFormat.test(raw)) return requestDigest(raw);
}

export async function resolveEmailSession(raw: string | null | undefined): Promise<{ email: string } | null> {
  const hash = emailSessionHash(raw);
  if (!hash) return null;
  const result = await database().query<{ email: string }>(
    'SELECT email FROM email_auth_sessions WHERE session_hash = $1 AND expires_at > clock_timestamp()',
    [hash],
  );
  return result.rows[0] ?? null;
}

export async function revokeEmailSession(raw: string | null | undefined): Promise<void> {
  const hash = emailSessionHash(raw);
  if (hash) await database().query('DELETE FROM email_auth_sessions WHERE session_hash = $1', [hash]);
}

export async function purgeExpiredEmailAuthData(): Promise<void> {
  await database().query(`DELETE FROM email_auth_challenges WHERE email_hash IN (
    SELECT email_hash FROM email_auth_challenges WHERE expires_at <= now()
    ORDER BY expires_at LIMIT 100 FOR UPDATE SKIP LOCKED
  )`);
  await database().query(`DELETE FROM email_auth_sessions WHERE session_hash IN (
    SELECT session_hash FROM email_auth_sessions WHERE expires_at <= now()
    ORDER BY expires_at LIMIT 100 FOR UPDATE SKIP LOCKED
  )`);
}
