import { database } from '../../shared/db';
import { appOrigin } from '../../shared/app-origin';
import { configuredValue, positiveCents } from '../../vehicles/application/history-config';

export function guestOrdersEnabled(env = process.env) {
  if (env.GUEST_ORDERS_ENABLED !== 'true' || env.CHECKOUT_RELEASE_READY !== 'true' ||
      env.PAYMENTS_ENABLED !== 'true' || env.REPORT_WORKER_ENABLED !== 'true' ||
      !positiveCents(env.GUEST_DAILY_PROVIDER_LIMIT_CENTS) || env.MP_CHECKOUT_MODE !== 'production' || !/^[1-9][0-9]*$/.test(env.MP_COLLECTOR_ID ?? '') ||
      !configuredValue(env.MP_ACCESS_TOKEN) || !configuredValue(env.MP_WEBHOOK_SECRET) ||
      ['REQUEST_GUARD_SECRET', 'WORKER_TRIGGER_SECRET'].some(name =>
        Buffer.byteLength(configuredValue(env[name]) ?? '') < 32)) return false;
  try {
    appOrigin(env.APP_BASE_URL);
    return true;
  } catch {
    return false;
  }
}

export async function guestWorkerHealthy() {
  const result = await database().query(
    "SELECT 1 FROM guest_worker_heartbeat WHERE singleton AND checked_at > now()-interval '2 minutes'",
  );
  return Boolean(result.rowCount);
}
