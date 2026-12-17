import { readSmallJson } from '../../../../modules/shared/request-body';
import { reportAnalyticsSubject } from '../../../../modules/observability/analytics-consent';
import { trackServerCommerceEvent } from '../../../../modules/observability/posthog';
import { z } from 'zod';
import { requestEmailChallenge, verifyEmailChallenge } from '../../../../modules/auth/email-challenge';
import { emailAuthConfigured, resolveEmailSession, revokeEmailSession } from '../../../../modules/auth/email-session';

const email = z.string().trim().email().max(254);
const actions = z.discriminatedUnion('action', [
  z.object({ action: z.literal('request'), email }),
  z.object({ action: z.literal('verify'), email, code: z.string().regex(/^\d{6}$/) }),
  z.object({ action: z.literal('session') }),
  z.object({ action: z.literal('logout') }),
]);
const headers = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' };

function respond(data: unknown, status = 200) {
  return Response.json(data, { headers, status });
}

export async function POST(request: Request) {
  const input = actions.safeParse(await readSmallJson(request));
  if (!input.success) return respond({ code: 'INVALID_REQUEST' }, 400);
  const action = input.data;
  const session = request.headers.get('x-placa-email-session');
  const browser = request.headers.get('x-placa-session');
  try {
    if (action.action === 'session') {
      const verified = await resolveEmailSession(session);
      return verified ? respond(verified) : respond({ code: 'UNAUTHORIZED' }, 401);
    }
    if (action.action === 'logout') {
      await revokeEmailSession(session);
      return respond({ ok: true });
    }
    if (!emailAuthConfigured()) return respond({ code: 'EMAIL_AUTH_UNAVAILABLE' }, 503);

    if (action.action === 'request') {
      await requestEmailChallenge(action.email, browser);
      return respond({ accepted: true }, 202);
    }
    const verified = await verifyEmailChallenge(action.email, action.code, session, browser);
    if (verified) {
      const subject = await reportAnalyticsSubject(request.headers.get('x-placa-analytics-session'));
      void trackServerCommerceEvent('email_otp_verified', {}, undefined, subject);
    }
    if (!verified) trackServerCommerceEvent('otp_validation_failed', { reason: 'rejected' });
    return verified ? respond(verified) : respond({ code: 'INVALID_OR_EXPIRED_CODE' }, 401);
  } catch {
    return respond({ code: 'EMAIL_AUTH_UNAVAILABLE' }, 503);
  }
}
