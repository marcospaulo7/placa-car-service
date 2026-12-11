type Environment = Readonly<Record<string, string | undefined>>;

const providers = {
  placadata: { key: 'PLACADATA_API_KEY', cost: 'PLACADATA_PLATE_LOOKUP_COST_CENTS', minimum: 1 },
  credpro: { key: 'CREDPRO_API_KEY', cost: 'CREDPRO_VEHICLE_LOOKUP_COST_CENTS', minimum: 12 },
} as const;

export function vehicleLookupConfiguration(env: Environment = process.env) {
  const code = env.VEHICLE_PROVIDER;
  if (env.OWNER_LOOKUP_ENABLED !== 'true' || (code !== 'placadata' && code !== 'credpro')) return null;
  const settings = providers[code];
  const key = env[settings.key]?.trim();
  const rawCost = env[settings.cost] ?? '';
  const costCents = Number(rawCost);
  if (!key || /^PLACEHOLDER/i.test(key) || (code === 'credpro' && key.startsWith('cpk_test_')) ||
      !/^\d+$/.test(rawCost) || !Number.isSafeInteger(costCents) || costCents < settings.minimum) return null;
  const guard = env.REQUEST_GUARD_SECRET ?? '';
  if (/^PLACEHOLDER/i.test(guard) || Buffer.byteLength(guard) < 32) return null;
  return { code, key, costCents };
}

export function freeLookupEnabled(env: Environment = process.env) {
  return vehicleLookupConfiguration(env) !== null;
}

export function publicLookupEnabled(env: Environment = process.env) {
  if (env.GUEST_COMMERCIAL_V1_ENABLED === 'true' || env.GUEST_ORDERS_ENABLED === 'true' || env.PUBLIC_PLATE_LOOKUP_ENABLED !== 'true') return false;
  const provider = vehicleLookupConfiguration(env);
  return provider?.code === 'placadata' && provider.costCents === 10;
}
