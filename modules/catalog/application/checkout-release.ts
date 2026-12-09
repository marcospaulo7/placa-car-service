import {appOrigin} from '../../shared/app-origin.ts';
import {
  configuredValue,
  historyConfiguration,
  positiveCents,
  type HistoryProduct,
} from '../../vehicles/application/history-config.ts';

const requiredFlags = [
  'PAYMENTS_ENABLED',
  'CHECKOUT_RELEASE_READY',
  'HISTORY_LOOKUP_ENABLED',
  'REPORT_WORKER_ENABLED',
  'EMAIL_ENABLED',
] as const;

const requiredSecrets = [
  'REQUEST_GUARD_SECRET',
  'REPORT_DELIVERY_SECRET',
  'WORKER_TRIGGER_SECRET',
] as const;

type Environment = Readonly<Record<string, string | undefined>>;

export function checkoutHistoryQuotes(env: Environment = process.env): Partial<Record<HistoryProduct, number>> {
  if (env.MP_CHECKOUT_MODE !== 'sandbox' && env.MP_CHECKOUT_MODE !== 'production') return {};
  if (!requiredFlags.every(name => env[name] === 'true')) return {};
  if (!configuredValue(env.MP_ACCESS_TOKEN) || !configuredValue(env.MP_WEBHOOK_SECRET) ||
      !/^[1-9][0-9]*$/.test(env.MP_COLLECTOR_ID ?? '')) return {};
  if (!requiredSecrets.every(name => Buffer.byteLength(configuredValue(env[name]) ?? '') >= 32)) return {};
  if (env.EMAIL_PROVIDER !== 'resend' || !configuredValue(env.RESEND_API_KEY) ||
      !configuredValue(env.EMAIL_FROM)) return {};
  try {
    appOrigin(env.APP_BASE_URL);
  } catch {
    return {};
  }

  const history = historyConfiguration(env);
  const max = positiveCents(env.HISTORY_MAX_COST_CENTS);
  if (!history || max === undefined) return {};

  const quotes: Partial<Record<HistoryProduct, number>> = {};
  if (history.provenance <= max) quotes.provenance = history.provenance;
  if (history.provider === 'credpro' && history.complete <= max) quotes.complete = history.complete;
  return quotes;
}
