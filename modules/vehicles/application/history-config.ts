type Environment = Readonly<Record<string, string | undefined>>;

export type HistoryProduct = 'provenance' | 'complete';

export function configuredValue(value: string | undefined): string | undefined {
  const normalized = value?.trim();
  return normalized && !normalized.startsWith('PLACEHOLDER') ? normalized : undefined;
}

export function positiveCents(value: string | undefined): number | undefined {
  if (!value || !/^\d+$/.test(value)) return undefined;
  const cents = Number(value);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : undefined;
}

export function historyConfiguration(env: Environment) {
  if (env.HISTORY_PROVIDER === 'placadata') {
    const key = configuredValue(env.PLACADATA_API_KEY);
    const provenance = positiveCents(env.PLACADATA_HISTORY_COST_CENTS);
    if (key && provenance) return { provider: 'placadata', key, provenance } as const;
  }

  if (env.HISTORY_PROVIDER === 'credpro') {
    const key = configuredValue(env.CREDPRO_API_KEY);
    const provenance = positiveCents(env.CREDPRO_PROVENANCE_MAX_CENTS);
    const complete = positiveCents(env.CREDPRO_COMPLETE_MAX_CENTS);
    if (key && !key.startsWith('cpk_test_') && provenance && complete) return { provider: 'credpro', key, provenance, complete } as const;
  }
}
