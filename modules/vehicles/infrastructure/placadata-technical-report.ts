import { z } from 'zod';
import { supportedPlacadataTechnicalGroups } from '../../catalog/application/commercial-plans.ts';
import { parsePlacadataVehicle } from '../../consultations/infrastructure/placadata.ts';
import { normalizePlate } from '../domain/plate.ts';
import { checkPlacadataBalance } from './placadata-billing.ts';

const providerPayload = z.object({
  placa: z.string().optional(),
  dadosPlaca: z.object({
    placa: z.string().optional(),
    marca: z.string().optional(),
    MARCA: z.string().optional(),
    modelo: z.string().optional(),
    MODELO: z.string().optional(),
    anoModelo: z.union([z.number(), z.string()]).optional(),
    anoFabricacao: z.union([z.number(), z.string()]).optional(),
    ano: z.union([z.number(), z.string()]).optional(),
    cor: z.string().optional(),
    combustivel: z.string().optional(),
  }).nullish(),
  dadosBasicos: z.object({
    placa: z.string().optional(),
    marca: z.string().optional(),
    modelo: z.string().optional(),
    anoModelo: z.union([z.number(), z.string()]).optional(),
    anoFabricacao: z.union([z.number(), z.string()]).optional(),
    cor: z.string().optional(),
    combustivel: z.string().optional(),
  }).nullish(),
  fipe: z.unknown().optional(),
  fichaCompleta: z.unknown().optional(),
  versaoFipe: z.unknown().optional(),
  avisos: z.unknown().optional(),
  situacaoGrupos: z.unknown().optional(),
});

function safeLabel(value: string | undefined) {
  const label = value?.trim();
  return label && /^[\p{L}][\p{L}\p{M} /.()+-]{0,39}$/u.test(label) ? label : undefined;
}

function year(value: string | number | undefined) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1900 && parsed <= 2100 ? parsed : undefined;
}

export function parsePlacadataTechnicalReport(payload: unknown, plate: string) {
  const raw = providerPayload.parse(payload);
  const data = raw.dadosPlaca;
  const basics = raw.dadosBasicos;
  if (basics?.placa && normalizePlate(basics.placa) !== plate) throw Error('PLATE_MISMATCH');
  // A provider warning or an unfamiliar version marker cannot prove a FIPE match.
  const exactVersion = raw.versaoFipe == null || raw.versaoFipe === 'exata';
  const warnings = raw.avisos != null && (!Array.isArray(raw.avisos) || raw.avisos.length > 0);
  const outcomes = raw.situacaoGrupos;
  const hasUnavailableGroups = outcomes != null &&
    (typeof outcomes !== 'object' || Array.isArray(outcomes) ||
      Object.values(outcomes).some(result => result !== 'ok' && result !== 'disponivel'));
  const trustTechnicalMatch = exactVersion && !warnings && !hasUnavailableGroups;
  const identity = parsePlacadataVehicle({
    placa: raw.placa ?? basics?.placa,
    dadosPlaca: data ? {
      placa: data.placa, marca: data.marca ?? data.MARCA,
      modelo: data.modelo ?? data.MODELO, anoModelo: data.anoModelo,
    } : undefined,
    dadosBasicos: basics,
    fipe: trustTechnicalMatch ? raw.fipe : undefined,
    fichaCompleta: trustTechnicalMatch ? raw.fichaCompleta : undefined,
  }, plate, true);
  if (!identity.fipe.length && !Object.keys(identity.technical).length) throw Error('TECHNICAL_COVERAGE_UNAVAILABLE');
  return {
    vehicleIdentity: { plate, make: identity.make, model: identity.model, year: identity.year,
      manufactureYear: year(data?.anoFabricacao ?? basics?.anoFabricacao), source: 'placadata' as const },
    color: safeLabel(data?.cor ?? basics?.cor),
    fuel: safeLabel(data?.combustivel ?? basics?.combustivel),
    technical: identity.technical,
    fipe: identity.fipe,
  };
}

export class PlacadataTechnicalReport {
  private readonly key: string;
  private readonly transport: typeof fetch;

  constructor(key: string, transport: typeof fetch = fetch) {
    this.key = key;
    this.transport = transport;
  }

  async lookup(input: string, requestedGroups: readonly string[]) {
    const plate = normalizePlate(input);
    const groups = [...new Set(requestedGroups)];
    const identificationGroups = groups.filter(group => group === 'placa' || group === 'dados-basicos');
    const allowedGroups: readonly string[] = supportedPlacadataTechnicalGroups;
    if (!this.key || this.key.startsWith('PLACEHOLDER') || !groups.includes('ficha') ||
        identificationGroups.length !== 1 || groups.some(group => !allowedGroups.includes(group))) {
      throw Error('TECHNICAL_CONFIGURATION_INVALID');
    }
    const url = new URL('https://api.placadata.com/veiculo/' + plate);
    url.searchParams.set('campos', groups.join(','));
    const response = await this.transport(url, {
      headers: { 'x-api-key': this.key },
      signal: AbortSignal.timeout(65000),
      cache: 'no-store',
      redirect: 'error',
    });
    await checkPlacadataBalance(response);
    if (!response.ok) throw Error('TECHNICAL_PROVIDER_UNAVAILABLE');
    return parsePlacadataTechnicalReport(await response.json(), plate);
  }
}
