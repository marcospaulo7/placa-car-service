import { randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { database } from '../shared/db';
import { allowRequest, requestDigest, subjectDigest } from '../shared/request-guards';
import { resolveEmailProvider } from '../notifications/infrastructure/provider-registry';
import { emailAuthSecret, EMAIL_SESSION_SECONDS, emailSessionHash } from './email-session';

const maximumAttempts = 5;
const defaultDailySendLimit = 100;

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

function requireAuthSecret() {
  const secret = emailAuthSecret();
  if (!secret) throw new Error('EMAIL_AUTH_UNAVAILABLE');
  return secret;
}

function dailySendLimit() {
  const value = process.env.EMAIL_AUTH_DAILY_LIMIT?.trim();
  if (!value) return defaultDailySendLimit;
  const limit = Number(value);
  if (!Number.isSafeInteger(limit) || limit < 1) throw new Error('EMAIL_AUTH_UNAVAILABLE');
  return limit;
}

function challengeHash(challengeId: string, emailHash: string, code: string, secret: string) {
  return subjectDigest(`email-otp:${challengeId}:${emailHash}:${code}`, secret);
}

export async function requestEmailChallenge(input: string, browserSession?: string | null) {
  const secret = requireAuthSecret();
  const email = normalizeEmail(input);
  const emailHash = subjectDigest(`email-auth:${email}`, secret);
  const globalHash = subjectDigest('email-auth:global', secret);
  const limit = dailySendLimit();

  // Permit one address-specific attempt per minute before accounting for global load.
  if (!await allowRequest('email-otp-address-send', emailHash, 1)) return;
  const browserHash = emailSessionHash(browserSession);
  if (browserHash && !await allowRequest('email-otp-browser-send', browserHash, 3)) return;
  if (!await allowRequest('email-otp-global-send', globalHash, 15)) return;

  const id = randomUUID();
  const code = String(randomInt(1_000_000)).padStart(6, '0');
  const db = await database().connect();
  try {
    await db.query('BEGIN');
    const challenge = await db.query(
      `INSERT INTO email_auth_challenges (email_hash, challenge_id, code_hash, issued_at, expires_at)
       VALUES ($1, $2, $3, now(), now() + interval '10 minutes')
       ON CONFLICT (email_hash) DO UPDATE SET challenge_id = excluded.challenge_id,
         code_hash = excluded.code_hash, issued_at = excluded.issued_at, expires_at = excluded.expires_at,
         failed_attempts = 0, consumed_at = NULL
       WHERE email_auth_challenges.issued_at <= now() - interval '1 minute'
       RETURNING challenge_id`,
      [emailHash, id, challengeHash(id, emailHash, code, secret)],
    );
    if (challenge.rowCount !== 1) {
      await db.query('ROLLBACK');
      return;
    }
    const daily = await db.query(
      `INSERT INTO request_rate_windows (scope, subject_hash, window_start, hits)
       VALUES ('email-otp-daily-send', $1, date_trunc('day', now()), 1)
       ON CONFLICT (scope, subject_hash, window_start) DO UPDATE SET hits = request_rate_windows.hits + 1
       WHERE request_rate_windows.hits < $2 RETURNING hits`,
      [globalHash, limit],
    );
    if (daily.rowCount !== 1) {
      await db.query('ROLLBACK');
      return;
    }
    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }

  try {
    await resolveEmailProvider().send({
      to: email,
      subject: 'Seu código de acesso ao Placa Car',
      text: `Seu código para acessar o Placa Car é ${code}. Ele vale por 10 minutos e só pode ser usado uma vez. Se você não solicitou o código, ignore esta mensagem.`,
      idempotencyKey: `email-auth-${id}`,
    });
  } catch {
    // Preserve the cooldown and quota on uncertain sends. Provider errors can contain personal information.
    console.error('EMAIL_AUTH_SEND_FAILED');
  }
}

export async function verifyEmailChallenge(
  input: string,
  code: string,
  currentSession?: string | null,
  browserSession?: string | null,
): Promise<{ session: string; email: string } | null> {
  const secret = requireAuthSecret();
  const email = normalizeEmail(input);
  const emailHash = subjectDigest(`email-auth:${email}`, secret);
  if (!await allowRequest('email-otp-address-verify', emailHash, maximumAttempts)) return null;
  const browserHash = emailSessionHash(browserSession);
  if (browserHash && !await allowRequest('email-otp-browser-verify', browserHash, maximumAttempts)) return null;
  if (!await allowRequest('email-otp-global-verify', subjectDigest('email-auth:global', secret), 60)) return null;

  const db = await database().connect();
  try {
    await db.query('BEGIN');
    const found = await db.query<{ challenge_id: string; code_hash: string }>(
      `SELECT challenge_id, code_hash FROM email_auth_challenges
       WHERE email_hash = $1 AND consumed_at IS NULL
         AND expires_at > clock_timestamp() AND failed_attempts < $2 FOR UPDATE`,
      [emailHash, maximumAttempts],
    );
    const challenge = found.rows[0];
    if (!challenge) {
      await db.query('ROLLBACK');
      return null;
    }
    const expected = Buffer.from(challengeHash(challenge.challenge_id, emailHash, code, secret), 'hex');
    const stored = Buffer.from(challenge.code_hash, 'hex');
    if (stored.length !== expected.length || !timingSafeEqual(stored, expected)) {
      await db.query('UPDATE email_auth_challenges SET failed_attempts = failed_attempts + 1 WHERE email_hash = $1', [emailHash]);
      await db.query('COMMIT');
      return null;
    }

    const consumed = await db.query(
      `UPDATE email_auth_challenges SET consumed_at = clock_timestamp()
       WHERE email_hash = $1 AND expires_at > clock_timestamp()
       RETURNING email_hash`,
      [emailHash],
    );
    if (consumed.rowCount !== 1) {
      await db.query('ROLLBACK');
      return null;
    }
    const previousHash = emailSessionHash(currentSession);
    if (previousHash) await db.query('DELETE FROM email_auth_sessions WHERE session_hash = $1', [previousHash]);
    const session = randomBytes(32).toString('base64url');
    await db.query(
      `INSERT INTO email_auth_sessions (session_hash, email, expires_at)
       VALUES ($1, $2, clock_timestamp() + ($3::int * interval '1 second'))`,
      [requestDigest(session), email, EMAIL_SESSION_SECONDS],
    );
    await db.query('COMMIT');
    return { session, email };
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }
}
