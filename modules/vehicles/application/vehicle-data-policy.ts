import { positiveCents } from './history-config.ts';
import type { LedgerProvider } from '../../shared/provider-request-ledger.ts';

const secondsPerDay = 86_400;
const categories = {
  identity: ['IDENTITY', 30 * secondsPerDay],
  catalog: ['CATALOG', 90 * secondsPerDay],
  fipe: ['FIPE', 31 * secondsPerDay],
  auction: ['AUCTION', secondsPerDay],
  accident: ['ACCIDENT', secondsPerDay],
  theft: ['THEFT', secondsPerDay],
  recall: ['RECALL', secondsPerDay],
  lien: ['LIEN', secondsPerDay],
  judicial_restriction: ['JUDICIAL_RESTRICTION', secondsPerDay],
  administrative_restriction: ['ADMINISTRATIVE_RESTRICTION', secondsPerDay],
} as const;

export type VehicleDataCategory = keyof typeof categories;
export type ProvenanceCategory = Exclude<VehicleDataCategory, 'identity' | 'catalog' | 'fipe'>;

const providerName: Record<LedgerProvider, string> = {
  placadata: 'PLACADATA',
  api_placas: 'API_PLACAS',
  credpro: 'CREDPRO',
};

type Environment = Readonly<Record<string, string | undefined>>;

export function vehicleDataTtl(
  provider: LedgerProvider,
  category: VehicleDataCategory,
  purpose: 'persist' | 'reuse',
  env: Environment = process.env,
) {
  if (env.FEATURE_VEHICLE_PERSISTENCE_ENABLED !== 'true') return;
  const [name, ceiling] = categories[category];
  const providerKey = providerName[provider];
  if (env[`VEHICLE_${providerKey}_${name}_PERSISTENCE_APPROVED`] !== 'true') return;
  if (purpose === 'reuse' &&
      (env.FEATURE_VEHICLE_CACHE_ENABLED !== 'true' ||
       env[`FEATURE_${providerKey}_CACHE_ENABLED`] !== 'true' ||
       env[`VEHICLE_${providerKey}_${name}_REUSE_APPROVED`] !== 'true')) return;
  const configured = env[`VEHICLE_${name}_TTL_SECONDS`];
  const ttl = configured === undefined ? ceiling : positiveCents(configured);
  return ttl === undefined ? undefined : Math.min(ceiling, ttl);
}
