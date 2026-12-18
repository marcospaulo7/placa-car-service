import { resolveEmailSession, emailSessionHash } from '../../../../modules/auth/email-session';
import { adminEnabled, adminEmailAllowed } from '../../../../modules/observability/admin-auth';
import { metricsAuthorization } from '../../../../modules/observability/metrics-auth';
import { operationsSnapshot } from '../../../../modules/observability/operations-snapshot';
import { allowRequest, subjectDigest } from '../../../../modules/shared/request-guards';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' };
const response = (data: unknown, status = 200) => Response.json(data, { status, headers });

export async function GET(request: Request) {
  if (!adminEnabled() || metricsAuthorization(request.headers.get('authorization'), process.env.OPERATIONS_ADMIN_BFF_SECRET) !== 'allowed') {
    return response({ code: 'NOT_FOUND' }, 404);
  }
  const raw = request.headers.get('x-placa-email-session');
  if (!emailSessionHash(raw)) return response({ code: 'NOT_FOUND' }, 404);
  try {
    const verified = await resolveEmailSession(raw);
    if (!adminEmailAllowed(verified?.email)) return response({ code: 'NOT_FOUND' }, 404);
    // A non-admin browser must not exhaust the administrator's rate-limit window.
    const scope = subjectDigest('operations-admin-global', process.env.REQUEST_GUARD_SECRET ?? '');
    if (!await allowRequest('operations-admin', scope, 30, 60)) return response({ code: 'LIMITED' }, 429);
    return response(await operationsSnapshot());
  } catch {
    return response({ code: 'UNAVAILABLE' }, 503);
  }
}
