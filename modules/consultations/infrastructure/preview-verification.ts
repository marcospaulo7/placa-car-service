import { createHmac, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';

const windowMilliseconds = 60_000;

export function validPreviewRequest(
  secret: string, signature: string, timestamp: string, session: string, ip: string, plate: string, token: string,
  now = Date.now(),
) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(session) || !isIP(ip) ||
      !/^\d{13}$/.test(timestamp) || Math.abs(now - Number(timestamp)) > windowMilliseconds ||
      !/^[a-f0-9]{64}$/.test(signature)) return false;
  const expected = createHmac('sha256', secret)
    .update(JSON.stringify([timestamp, session, ip, plate, token]))
    .digest();
  return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
}

export async function verifyPreviewTurnstile(
  secret: string, hostname: string, token: string, ip: string, transport: typeof fetch = fetch,
): Promise<'verified' | 'invalid' | 'unavailable'> {
  try {
    const response = await transport('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret, response: token, remoteip: ip }),
      signal: AbortSignal.timeout(5000),
      redirect: 'error',
      cache: 'no-store',
    });
    if (!response.ok) return 'unavailable';
    const data: { success?: unknown; hostname?: unknown; action?: unknown; 'error-codes'?: unknown } = await response.json();
    if (Array.isArray(data?.['error-codes']) && data['error-codes'].includes('internal-error')) return 'unavailable';
    if (!data || typeof data.success !== 'boolean') return 'unavailable';
    return data.success === true && data.hostname === hostname && data.action === 'vehicle_preview' ? 'verified' : 'invalid';
  } catch {
    return 'unavailable';
  }
}
