import { resolveEmailSession } from '../../../../modules/auth/email-session';
import { validPreviewRequest, verifyPreviewTurnstile } from '../../../../modules/consultations/infrastructure/preview-verification';
import { database } from '../../../../modules/shared/db';
import { readSmallJson } from '../../../../modules/shared/request-body';
import { allowRequest, requestDigest, subjectDigest } from '../../../../modules/shared/request-guards';

const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
const reply = (status: number, payload: object) => Response.json(payload, { status, headers });

export async function POST(request: Request) {
  const key = process.env.VEHICLE_PREVIEW_BFF_SECRET?.trim();
  const secret = process.env.VEHICLE_PREVIEW_TURNSTILE_SECRET?.trim();
  const siteKey = process.env.VEHICLE_PREVIEW_TURNSTILE_SITE_KEY?.trim();
  const hostname = process.env.VEHICLE_PREVIEW_TURNSTILE_HOSTNAME?.trim().toLowerCase();
  if (!key || Buffer.byteLength(key) < 32 || /^placeholder/i.test(key) || !secret || !siteKey || !hostname) {
    return reply(503, { status: 'unavailable' });
  }
  const body = await readSmallJson(request);
  if (!body || typeof body.token !== 'string' || body.token.length > 2048) return reply(400, { status: 'invalid' });
  const session = request.headers.get('x-placa-session') ?? '';
  const ip = request.headers.get('x-placa-preview-ip') ?? '';
  if (!validPreviewRequest(key, request.headers.get('x-placa-preview-signature') ?? '',
    request.headers.get('x-placa-preview-timestamp') ?? '', session, ip, 'turnstile-diagnostic', body.token)) {
    return reply(401, { status: 'unauthorized' });
  }
  try {
    const identity = await resolveEmailSession(request.headers.get('x-placa-email-session'));
    if (!identity) return reply(401, { status: 'unauthorized' });
    if (!body.token) return reply(200, { siteKey });
    if (!await allowRequest('turnstile-diagnostic-email', subjectDigest(identity.email, key), 5) ||
        !await allowRequest('turnstile-diagnostic-global', subjectDigest('diagnostic', key), 30)) {
      return reply(429, { status: 'limited' });
    }
    const used = await database().query(
      'INSERT INTO vehicle_preview_turnstile_tokens(token_hash) VALUES($1) ON CONFLICT DO NOTHING',
      [requestDigest(body.token)],
    );
    if (!used.rowCount) return reply(422, { status: 'invalid' });
    const result = await verifyPreviewTurnstile(secret, hostname, body.token, ip);
    return reply(result === 'verified' ? 200 : result === 'invalid' ? 422 : 503, { status: result });
  } catch {
    return reply(503, { status: 'unavailable' });
  }
}
