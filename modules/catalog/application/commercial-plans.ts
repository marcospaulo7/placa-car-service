import { configuredValue, positiveCents } from '../../vehicles/application/history-config.ts';

type Environment = Readonly<Record<string, string | undefined>>;
type PlanCode = 'technical' | 'full';

export const supportedPlacadataTechnicalGroups = ['placa', 'dados-basicos', 'ficha', 'historico-fipe'] as const;
const technicalGroups = new Set<string>(supportedPlacadataTechnicalGroups);
const provenanceItems = new Set(['leilao', 'leilao_completo', 'sinistro', 'roubo_furto',
  'recall', 'gravame', 'renajud']);

export function commercialV2Enabled(env: Environment = process.env) {
  return env.COMMERCIAL_V2_ENABLED === 'true';
}

export const provisionalCommercialPrices = { technical: 1290, full: 3990 } as const;

function selectedGroups(input: string | undefined) {
  const entries = input?.split(',').map(value => value.trim()) ?? [];
  return [...new Set(entries)];
}

export type CommercialPlanComponent = {
  provider: 'placadata' | 'credpro';
  groups: string[];
  costCents: number;
};

export function approvedCommercialPlan(plan: PlanCode, priceCents: number, env: Environment = process.env, fulfillment = false):
  { components: CommercialPlanComponent[]; costCents: number } | undefined {
  if ((!fulfillment && (!commercialV2Enabled(env) || env.FEATURE_CHECKOUT_ENABLED !== 'true')) ||
      env.COMMERCIAL_V2_PLACADATA_TERMS_APPROVED !== 'true' ||
      (env.VEHICLE_TECHNICAL_PROVIDER ?? 'placadata') !== 'placadata') return;

  const technical = plan === 'technical';
  const enableFlag = technical ? 'FEATURE_TECHNICAL_REPORT_ENABLED' : 'FEATURE_FULL_REPORT_ENABLED';
  const priceKey = technical ? 'COMMERCIAL_V2_TECHNICAL_APPROVED_PRICE_CENTS' : 'COMMERCIAL_V2_FULL_APPROVED_PRICE_CENTS';
  if (!fulfillment && (env[enableFlag] !== 'true' || positiveCents(env[priceKey]) !== priceCents)) return;

  const groups = selectedGroups(env.PLACADATA_TECHNICAL_GROUPS);
  const costCents = positiveCents(env.PLACADATA_TECHNICAL_REPORT_COST_CENTS);
  const identificationGroups = groups.filter(group => group === 'placa' || group === 'dados-basicos');
  const hasExtendedSelector = groups.includes('dados-basicos') || groups.includes('historico-fipe');
  if ((hasExtendedSelector && env.PLACADATA_EXTENDED_TECHNICAL_SELECTORS_APPROVED !== 'true') || !groups.includes('ficha') || groups.some(group => !technicalGroups.has(group)) ||
      identificationGroups.length !== 1 || !costCents) return;

  const components: CommercialPlanComponent[] = [{ provider: 'placadata', groups, costCents }];
  if (!technical) {
    if (env.VEHICLE_PROVENANCE_PROVIDER !== 'credpro' || env.CREDPRO_MODE !== 'live' ||
        env.FEATURE_CREDPRO_LIVE_ENABLED !== 'true' || env.COMMERCIAL_V2_CREDPRO_TERMS_APPROVED !== 'true') return;
    const items = selectedGroups(env.CREDPRO_FULL_REPORT_ITEMS);
    const provenanceCost = positiveCents(env.CREDPRO_FULL_REPORT_COST_CENTS);
    if (items.length === 0 || items.some(item => !provenanceItems.has(item)) ||
        (items.includes('leilao') && items.includes('leilao_completo')) || !provenanceCost) return;
    components.push({ provider: 'credpro', groups: items, costCents: provenanceCost });
  }
  const total = components.reduce((sum, component) => sum + component.costCents, 0);
  return Number.isSafeInteger(total) && total < priceCents ? { components, costCents: total } : undefined;
}

export function commercialV2Capabilities(freePreview: boolean, isV2 = commercialV2Enabled(), technicalAvailable = false, fullAvailable = false) {
  const unavailable = { available: false, reason: 'temporarily_unavailable' } as const;
  return {
    commercialV2: isV2,
    freePreview: freePreview ? { available: true } : unavailable,
    technicalReport: isV2 && technicalAvailable ? { available: true } : unavailable,
    fullReport: isV2 && fullAvailable ? { available: true } : unavailable,
  };
}


export function technicalFulfillmentConfiguration(env: Environment = process.env) {
  if (env.COMMERCIAL_V2_TECHNICAL_FULFILLMENT_APPROVED !== 'true' ||
      env.FEATURE_PLACADATA_ENABLED === 'false' ||
      env.REPORT_WORKER_ENABLED !== 'true' || env.MP_CHECKOUT_MODE !== 'production' ||
      env.COMMERCIAL_V2_PLACADATA_TERMS_APPROVED !== 'true') return undefined;
  const key = configuredValue(env.PLACADATA_API_KEY);
  const dailyLimit = positiveCents(env.GUEST_DAILY_PROVIDER_LIMIT_CENTS);
  if (!key || !dailyLimit || (env.VEHICLE_TECHNICAL_PROVIDER ?? 'placadata') !== 'placadata') return undefined;
  return { key, dailyLimit };
}
