import { database } from '../../shared/db';
import { appOrigin } from '../../shared/app-origin';
import { configuredValue, positiveCents } from '../../vehicles/application/history-config';

export function guestCheckoutBlockers(env = process.env) {
  const blockers: string[] = [];
  for (const name of ['CHECKOUT_RELEASE_READY', 'PAYMENTS_ENABLED', 'REPORT_WORKER_ENABLED']) {
    if (env[name] !== 'true') blockers.push(name);
  }
  if (!positiveCents(env.GUEST_DAILY_PROVIDER_LIMIT_CENTS)) blockers.push('GUEST_DAILY_PROVIDER_LIMIT_CENTS');
  if (env.MP_CHECKOUT_MODE !== 'production') blockers.push('MP_CHECKOUT_MODE');
  if (!/^[1-9][0-9]*$/.test(env.MP_COLLECTOR_ID ?? '')) blockers.push('MP_COLLECTOR_ID');
  for (const name of ['MP_ACCESS_TOKEN', 'MP_WEBHOOK_SECRET']) {
    if (!configuredValue(env[name])) blockers.push(name);
  }
  if (Buffer.byteLength(configuredValue(env.REQUEST_GUARD_SECRET) ?? '') < 32) blockers.push('REQUEST_GUARD_SECRET');
  if (env.GUEST_INLINE_WORKER_ENABLED !== 'true' &&
      Buffer.byteLength(configuredValue(env.WORKER_TRIGGER_SECRET) ?? '') < 32) {
    blockers.push('WORKER_TRIGGER_SECRET');
  }
  try {
    appOrigin(env.APP_BASE_URL);
  } catch {
    blockers.push('APP_BASE_URL');
  }
  return blockers;
}

export function guestOrdersEnabled(env = process.env) {
  return env.GUEST_ORDERS_ENABLED === 'true' && guestCheckoutBlockers(env).length === 0;
}

export async function guestWorkerHealthy() {
  const result = await database().query(
    "SELECT 1 FROM guest_worker_heartbeat WHERE singleton AND checked_at > now()-interval '2 minutes'",
  );
  return Boolean(result.rowCount);
}
