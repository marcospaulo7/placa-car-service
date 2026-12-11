import { positiveCents } from '../../vehicles/application/history-config.ts';
import { apiPlacasPreviewBinding } from '../infrastructure/api-placas.ts';

type Environment = Readonly<Record<string, string | undefined>>;

function configured(value: string | undefined, minimum = 1) {
  const valueTrimmed = value?.trim();
  if (!valueTrimmed || Buffer.byteLength(valueTrimmed) < minimum || /^PLACEHOLDER/i.test(valueTrimmed)) return;
  return valueTrimmed;
}

function configuredLimit(env: Environment, key: string, fallback: number) {
  const value = positiveCents(env[key] ?? String(fallback));
  return value && value <= 2_147_483_647 ? value : undefined;
}

export function vehiclePreviewConfiguration(env: Environment = process.env) {
  if (env.VEHICLE_PREVIEW_ENABLED !== 'true') return;
  const binding = apiPlacasPreviewBinding(env);
  const requestSecret = configured(env.REQUEST_GUARD_SECRET, 32);
  const bffSecret = configured(env.VEHICLE_PREVIEW_BFF_SECRET, 32);
  const turnstileSecret = configured(env.VEHICLE_PREVIEW_TURNSTILE_SECRET);
  const turnstileSiteKey = configured(env.VEHICLE_PREVIEW_TURNSTILE_SITE_KEY);
  const turnstileHostname = configured(env.VEHICLE_PREVIEW_TURNSTILE_HOSTNAME)?.toLowerCase();
  const dailyCents = positiveCents(env.VEHICLE_PREVIEW_DAILY_LIMIT_CENTS);
  const monthlyCents = positiveCents(env.VEHICLE_PREVIEW_MONTHLY_LIMIT_CENTS);
  const dailyCalls = configuredLimit(env, 'VEHICLE_PREVIEW_DAILY_LIMIT_CALLS', 100);
  const monthlyCalls = configuredLimit(env, 'VEHICLE_PREVIEW_MONTHLY_LIMIT_CALLS', 3000);
  const browserLimit = configuredLimit(env, 'VEHICLE_PREVIEW_BROWSER_HOURLY_LIMIT', 5);
  const ipLimit = configuredLimit(env, 'VEHICLE_PREVIEW_IP_HOURLY_LIMIT', 5);
  const globalLimit = configuredLimit(env, 'VEHICLE_PREVIEW_GLOBAL_MINUTE_LIMIT', 60);
  const cacheApproved = env.API_PLACAS_CACHE_APPROVED === 'true';
  const cacheSeconds = cacheApproved ? Number(env.VEHICLE_PREVIEW_CACHE_TTL_SECONDS ?? '900') : 0;
  const negativeCacheSeconds = cacheApproved ? Number(env.VEHICLE_PREVIEW_NEGATIVE_CACHE_TTL_SECONDS ?? '0') : 0;
  if (!binding || !requestSecret || !bffSecret || !turnstileSecret || !turnstileSiteKey ||
      !turnstileHostname || !/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(turnstileHostname) ||
      !dailyCents || !monthlyCents || !dailyCalls || !monthlyCalls ||
      !browserLimit || !ipLimit || !globalLimit ||
      !Number.isSafeInteger(cacheSeconds) || cacheSeconds < 0 || cacheSeconds > 2_147_483_647 ||
      !Number.isSafeInteger(negativeCacheSeconds) || negativeCacheSeconds < 0 || negativeCacheSeconds > 2_147_483_647 ||
      binding.costCents > Math.min(dailyCents, monthlyCents, 2_147_483_647)) return;
  return {
    binding, requestSecret, bffSecret, turnstileSecret, turnstileSiteKey, turnstileHostname,
    dailyCents, monthlyCents, dailyCalls, monthlyCalls,
    browserLimit, ipLimit, globalLimit, cacheSeconds, negativeCacheSeconds,
  };
}
