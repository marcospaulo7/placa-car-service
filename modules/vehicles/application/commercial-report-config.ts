import { configuredValue, positiveCents } from './history-config.ts';

type Environment = Readonly<Record<string, string | undefined>>;

export const commercialReportCoverage = ['color', 'fuel', 'auction', 'accident', 'theft', 'fipe'] as const;

export function commercialReportChassisApproved(env: Environment = process.env) {
  return env.PLACADATA_COMMERCIAL_CHASSIS_APPROVED === 'true';
}

export function commercialReportConfiguration(env: Environment = process.env) {
  if (env.GUEST_COMMERCIAL_V1_HISTORY_APPROVED !== 'true' || env.HISTORY_LOOKUP_ENABLED !== 'true' ||
      env.HISTORY_PROVIDER !== 'placadata') return undefined;
  const key = configuredValue(env.PLACADATA_API_KEY);
  const costCents = positiveCents(env.PLACADATA_COMMERCIAL_REPORT_COST_CENTS);
  const ceiling = positiveCents(env.HISTORY_MAX_COST_CENTS);
  if (!key || !costCents || !ceiling || costCents > ceiling) return undefined;
  const chassisApproved = commercialReportChassisApproved(env);
  const coverage = chassisApproved ? [...commercialReportCoverage, 'chassis' as const] : commercialReportCoverage;
  return { key, costCents, chassisApproved, coverage };
}
