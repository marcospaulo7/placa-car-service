import { readSmallJson } from '../../../../modules/shared/request-body';
import { z } from 'zod';
import { browserCommerceEvents } from '../../../../modules/observability/analytics-schema';
import { analyticsConsentActive, analyticsSessionId, storeAnalyticsConsent } from '../../../../modules/observability/analytics-consent';
import { metricsAuthorization } from '../../../../modules/observability/metrics-auth';
import { captureCommerceEvent, posthogConfiguration } from '../../../../modules/observability/posthog';
import { allowRequest, subjectDigest } from '../../../../modules/shared/request-guards';

const bodySchema = z.discriminatedUnion('action', [
  z.object({action: z.literal('consent'), enabled: z.boolean()}).strict(),
  z.object({action: z.literal('event'), event: z.enum(browserCommerceEvents), properties: z.record(z.string(), z.unknown()).optional()}).strict(),
]);
const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };

export async function POST(request: Request) {
  const auth = metricsAuthorization(request.headers.get('authorization'), process.env.POSTHOG_EVENT_BFF_SECRET);
  if (auth !== 'allowed') return new Response(null, { status: auth === 'disabled' ? 503 : 401, headers });
  const id = analyticsSessionId(request.headers.get('x-placa-analytics-session'));
  const payload = bodySchema.safeParse(await readSmallJson(request));
  if (!id || !payload.success) return new Response(null, { status: 400, headers });
  const data = payload.data;
  try {
    if (data.action === 'consent' && !data.enabled) {
      await storeAnalyticsConsent(id, false);
      return new Response(null, { status: 204, headers });
    }
    const config = posthogConfiguration();
    if (!config) return new Response(null, { status: 503, headers });
    const scope = data.action === 'consent' ? 'analytics-consent' : 'analytics-event';
    if (!await allowRequest(scope, subjectDigest(scope, config.secret), 120) ||
        !await allowRequest(scope, id, data.action === 'consent' ? 4 : 30)) {
      return new Response(null, { status: 429, headers });
    }
    if (data.action === 'consent') {
      await storeAnalyticsConsent(id, true);
      return new Response(null, { status: 204, headers });
    }
    if (await analyticsConsentActive(id)) await captureCommerceEvent(data.event, data.properties, 'browser', id);
    return new Response(null, { status: 204, headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
