export function freeLookupEnabled(env:Readonly<Record<string,string|undefined>> = process.env) {
  const key = env.PLACADATA_API_KEY;
  const costCents = Number(env.PLACADATA_PLATE_LOOKUP_COST_CENTS);
  return env.OWNER_LOOKUP_ENABLED === 'true'
    && env.VEHICLE_PROVIDER === 'placadata'
    && !!key?.trim()
    && !/^PLACEHOLDER/i.test(key.trim())
    && Number.isSafeInteger(costCents)
    && costCents > 0
    && !/^PLACEHOLDER/i.test(env.REQUEST_GUARD_SECRET ?? '')
    && Buffer.byteLength(env.REQUEST_GUARD_SECRET ?? '') >= 32;
}
