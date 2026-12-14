import { checkPlacadataBalance } from '../../vehicles/infrastructure/placadata-billing.ts';
import type { VehicleProvider, VehicleIdentity } from '../domain/provider';
import { normalizePlate } from '../../vehicles/domain/plate.ts';

export type EnrichedVehicle = VehicleIdentity & {
  fipe: { month: string; priceCents: number }[];
  technical: Record<string, string>;
};

export function parsePrice(value: unknown): number | null {
  if (typeof value !== 'string' || !/^R\$\s*(?:\d+|\d{1,3}(?:\.\d{3})+),\d{2}$/.test(value)) return null;
  const cents = Number(value.replace(/[^0-9]/g, ''));
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function label(value: unknown) {
  return typeof value === 'string' ? value.trim().slice(0, 200) : '';
}

function identity(value: unknown, yearField: 'anoModelo' | 'ano') {
  const row = record(value);
  const make = label(row.marca);
  const model = label(row.modelo);
  const year = Number(row[yearField]);
  if (!make || !model || !Number.isInteger(year) || year < 1900 || year > 2100) return null;
  return { make, model, year };
}

function comparisonLabel(value: string) {
  return value.normalize('NFD').replace(/\p{Mark}/gu, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
}

function identityTitle(value: NonNullable<ReturnType<typeof identity>>) {
  return comparisonLabel(`${value.make} ${value.model} ${value.year}`);
}

export function parsePlacadataVehicle(payload: unknown, plate: string, requireRegisteredMatch = false): EnrichedVehicle {
  const raw = record(payload);
  const plateData = record(raw.dadosPlaca);
  const returnedPlates = [raw.placa, plateData.placa];
  if (requireRegisteredMatch && returnedPlates.every(value => value == null)) throw Error('PLATE_MISMATCH');
  for (const returnedPlate of returnedPlates) {
    if (returnedPlate != null && (typeof returnedPlate !== 'string' || normalizePlate(returnedPlate) !== plate)) {
      throw Error('PLATE_MISMATCH');
    }
  }
  const registered = identity(plateData, 'anoModelo') ?? identity(raw.dadosBasicos, 'anoModelo');
  const legacy = identity(raw.fipeBrasil, 'ano');
  const vehicle = registered ?? legacy;
  if (!vehicle || (requireRegisteredMatch && !registered)) throw Error('INVALID_PROVIDER_SCHEMA');

  const sheet = record(raw.fichaCompleta);
  const specs = record(sheet.especificacoes);
  const fipeIdentity = identity(raw.fipe, 'anoModelo');
  const matchesSheet = registered
    ? comparisonLabel(label(sheet.titulo)) === identityTitle(registered)
    : Boolean(legacy);
  const matchesFipe = registered
    ? fipeIdentity !== null && identityTitle(fipeIdentity) === identityTitle(registered) && matchesSheet
    : Boolean(legacy);
  const technical: Record<string, string> = {};
  if (matchesSheet) {
    for (const key of ['potencia', 'cilindrada', 'combustivel', 'cambio', 'transmissao', 'consumo', 'torque', 'potenciaMaxima', 'torqueMaximo']) {
      const value = label(specs[key]);
      if (value) technical[key] = value;
    }
  }

  const fipe: EnrichedVehicle['fipe'] = [];
  if (matchesFipe) {
    for (const value of Array.isArray(sheet.historicoFipe) ? sheet.historicoFipe.slice(0, 120) : []) {
      const row = record(value);
      const priceCents = parsePrice(row.valor);
      if (priceCents !== null && typeof row.mesAno === 'string' && /^(0[1-9]|1[0-2])\/\d{4}$/.test(row.mesAno)) {
        fipe.push({ month: row.mesAno, priceCents });
      }
    }
  }

  const legacyVersion = label(record(raw.fipeBrasil).versao);
  const modelKey = !registered && legacyVersion ? [vehicle.make, vehicle.model, legacyVersion].join('|') : undefined;
  const manufactureYear = Number(plateData.anoFabricacao ?? record(raw.dadosBasicos).anoFabricacao);
  return {
    plate, ...vehicle, technical, fipe, modelKey,
    ...(Number.isInteger(manufactureYear) && manufactureYear >= 1900 && manufactureYear <= vehicle.year
      ? { manufactureYear } : {}),
  };
}

export class Placadata implements VehicleProvider {
  private readonly key: string;
  private readonly enabled: boolean;
  private readonly transport: typeof fetch;
  private readonly requireRegisteredMatch: boolean;

  constructor(
    key: string,
    enabled: boolean,
    transport: typeof fetch = fetch,
    requireRegisteredMatch = false,
  ) {
    this.key = key;
    this.enabled = enabled;
    this.transport = transport;
    this.requireRegisteredMatch = requireRegisteredMatch;
  }

  async identify(input: string): Promise<EnrichedVehicle | null> {
    if (!this.enabled || !this.key || this.key.startsWith('PLACEHOLDER')) throw Error('PROVIDER_DISABLED');
    const plate = normalizePlate(input);
    const url = new URL('https://api.placadata.com/veiculo/' + plate);
    url.searchParams.set('campos', 'placa');
    const response = await this.transport(url, {
      headers: { 'x-api-key': this.key },
      signal: AbortSignal.timeout(10000),
      cache: 'no-store',
      redirect: 'error',
    });
    if (response.status === 404) return null;
    await checkPlacadataBalance(response);
    if (!response.ok) throw Error('PROVIDER_ERROR');
    return parsePlacadataVehicle(await response.json(), plate, this.requireRegisteredMatch);
  }
}
