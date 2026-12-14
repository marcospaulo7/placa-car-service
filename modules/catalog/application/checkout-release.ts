import { commercialV2Enabled } from './commercial-plans.ts';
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

export function checkoutReleaseBlockers(env: Environment = process.env): string[] {
  const missing: string[] = [];
  if (env.MP_CHECKOUT_MODE !== 'sandbox' && env.MP_CHECKOUT_MODE !== 'production') missing.push('MP_CHECKOUT_MODE');
  missing.push(...requiredFlags.filter(name => env[name] !== 'true'));
  for (const name of ['MP_ACCESS_TOKEN', 'MP_WEBHOOK_SECRET', 'RESEND_API_KEY', 'EMAIL_FROM']) {
    if (!configuredValue(env[name])) missing.push(name);
  }
  if (!/^[1-9][0-9]*$/.test(env.MP_COLLECTOR_ID ?? '')) missing.push('MP_COLLECTOR_ID');
  missing.push(...requiredSecrets.filter(name => Buffer.byteLength(configuredValue(env[name]) ?? '') < 32));
  if (env.EMAIL_PROVIDER !== 'resend') missing.push('EMAIL_PROVIDER');
  try {
    appOrigin(env.APP_BASE_URL);
  } catch {
    missing.push('APP_BASE_URL');
  }
  if (!historyConfiguration(env)) missing.push('Configuração do fornecedor de histórico');
  if (positiveCents(env.HISTORY_MAX_COST_CENTS) === undefined) missing.push('HISTORY_MAX_COST_CENTS');
  return missing;
}

export function checkoutHistoryQuotes(env: Environment = process.env): Partial<Record<HistoryProduct, number>> {
  if (commercialV2Enabled(env) || checkoutReleaseBlockers(env).length) return {};

  const history = historyConfiguration(env);
  const max = positiveCents(env.HISTORY_MAX_COST_CENTS);
  if (!history || max === undefined) return {};

  const quotes: Partial<Record<HistoryProduct, number>> = {};
  if (history.provenance <= max) quotes.provenance = history.provenance;
  if (history.provider === 'placadata' && history.complete !== undefined && history.complete <= max) quotes.complete = history.complete;
  return quotes;
}

export function publicReportCheckoutEnabled(env: Environment = process.env) {
  return !commercialV2Enabled(env) && env.GUEST_COMMERCIAL_V1_ENABLED !== 'true' && env.GUEST_ORDERS_ENABLED !== 'true' &&
    env.PUBLIC_REPORT_CHECKOUT_ENABLED === 'true' && Object.keys(checkoutHistoryQuotes(env)).length > 0;
}
