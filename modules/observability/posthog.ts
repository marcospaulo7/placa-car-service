import { createHmac, randomUUID } from 'node:crypto';
import { analyticsConsentActive } from './analytics-consent.ts';
import { sanitizeCommerceProperties, type ServerCommerceEvent } from './analytics-schema.ts';

import { createSecurityEventLimiter } from './security-event-limiter.ts';

const allowSecurityEvent = createSecurityEventLimiter();
const hosts = new Set(['https://us.i.posthog.com', 'https://eu.i.posthog.com']);
const maxInFlight = 20;
let inFlight = 0;

export function posthogConfiguration(env: Readonly<Record<string, string | undefined>> = process.env) {
  if (env.FEATURE_POSTHOG_ENABLED !== 'true') return;
  const token = env.POSTHOG_PROJECT_TOKEN?.trim();
  const secret = env.POSTHOG_ID_SECRET;
  const host = env.POSTHOG_HOST ?? 'https://us.i.posthog.com';
  if (!token || !/^phc_[A-Za-z0-9_-]{16,128}$/.test(token) || !secret || Buffer.byteLength(secret) < 32 ||
      /^PLACEHOLDER/i.test(secret) || !hosts.has(host)) return;
  return { token, host, secret };
}

function uniqueEventId(event: string, operation: string | undefined, secret: string) {
  if (!operation) return randomUUID();
  const hash = createHmac('sha256', secret).update(JSON.stringify(['analytics-event-v1', event, operation])).digest('hex');
  return hash.slice(0, 8) + '-' + hash.slice(8, 12) + '-4' + hash.slice(13, 16) +
    '-8' + hash.slice(17, 20) + '-' + hash.slice(20, 32);
}

export async function captureCommerceEvent(
  event: string, raw: unknown, origin: 'browser' | 'server', subject: string,
  operation?: string, options: { env?: Readonly<Record<string, string | undefined>>; fetch?: typeof fetch } = {},
) {
  const config = posthogConfiguration(options.env);
  if (!config || inFlight >= maxInFlight || (origin === 'server' && !allowSecurityEvent(event))) return;
  inFlight++;
  try {
    const uuid = uniqueEventId(event, operation, config.secret);
    const properties = sanitizeCommerceProperties(raw, origin, options.env);
    await (options.fetch ?? fetch)(new URL('/i/v0/e/', config.host), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
      redirect: 'error', signal: AbortSignal.timeout(1500),
      body: JSON.stringify({
        api_key: config.token, event, distinct_id: subject, uuid,
        properties: { ...properties, application: 'placa-car', $geoip_disable: true, $process_person_profile: false },
      }),
    });
  } catch {
    // Analytics é best effort. Nunca registre conteúdo retornado ou repita a requisição nesta rota.
  } finally {
    inFlight--;
  }
}

const participantEvents: ReadonlySet<ServerCommerceEvent> = new Set([
  'email_otp_verified', 'checkout_started', 'payment_approved', 'payment_failed',
  'report_processing_started', 'report_generated', 'report_generation_failed', 'report_viewed',
]);

export function trackServerCommerceEvent(
  event: ServerCommerceEvent, properties?: Record<string, unknown>, operation?: string, analyticsId?: string | null,
) {
  if (!posthogConfiguration()) return;
  void (async () => {
    try {
      const participant = participantEvents.has(event);
      if (participant && (!analyticsId || !await analyticsConsentActive(analyticsId))) return;
      await captureCommerceEvent(event, properties, 'server', participant && analyticsId ? analyticsId : 'placa-car-operacao', operation);
    } catch {
      // Relações de analytics têm disponibilidade independente de operações comerciais.
    }
  })();
}
