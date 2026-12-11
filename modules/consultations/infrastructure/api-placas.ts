import { positiveCents } from '../../vehicles/application/history-config.ts';
import { normalizePlate } from '../../vehicles/domain/plate.ts';
import type { VehicleIdentity, VehicleProvider } from '../domain/provider';

type Environment = Readonly<Record<string,string|undefined>>;

function record(value:unknown):Record<string,unknown>|undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return;
  return value as Record<string,unknown>;
}

function validToken(token:string) {
  return /^[!-~]{1,128}$/.test(token) && !/^PLACEHOLDER/i.test(token);
}

function matchesPlate(value:unknown,plate:string) {
  if (typeof value !== 'string') return false;
  try {
    return normalizePlate(value) === plate;
  } catch {
    return false;
  }
}

function optionalLabel(value: unknown) {
  if (typeof value !== 'string') return;
  const clean = value.trim();
  if (clean.length > 0 && clean.length <= 120 && !/[<>\x00-\x1f]/.test(clean)) return clean;
}

export class ApiPlacas implements VehicleProvider {
  private readonly token:string;
  private readonly transport:typeof fetch;

  constructor(token:string, transport:typeof fetch = fetch) {
    this.token = token;
    this.transport = transport;
  }

  async identify(input:string):Promise<VehicleIdentity|null> {
    if (!validToken(this.token)) throw Error('API_PLACAS_DISABLED');
    const plate = normalizePlate(input);
    const url = new URL('/v3/basico/' + plate,'https://wdapi2.com.br');
    const response = await this.transport(url,{
      headers:{Authorization:'Bearer ' + this.token,Accept:'application/json'},
      signal:AbortSignal.timeout(10000),
      redirect:'error',
      cache:'no-store'
    });

    if (response.status !== 200 && response.status !== 404) throw Error('API_PLACAS_ERROR');
    const payload = record(await response.json());
    if (response.status === 404 && payload?.error === true &&
        payload.codigo === 'placa_nao_encontrada' && matchesPlate(payload.placa,plate)) return null;
    const basic = record(payload?.basico);
    if (response.status !== 200 || payload?.error !== false || basic?.error !== false) {
      throw Error('API_PLACAS_ERROR');
    }

    const data = record(basic.dados);
    const returnedPlate = /^[A-Z]{3}\d{4}$/.test(plate) ? data?.placa_modelo_antigo : data?.placa_modelo_novo;
    if (!matchesPlate(returnedPlate,plate)) throw Error('PLATE_MISMATCH');

    const make = typeof data?.marca === 'string' ? data.marca.trim() : '';
    const model = typeof data?.modelo === 'string' ? data.modelo.trim() : '';
    const modelYear = data?.anoModelo;
    const year = typeof modelYear === 'string' && /^\d{4}$/.test(modelYear) ? Number(modelYear) : modelYear;
    if (!make || make.length > 200 || !model || model.length > 200 ||
        typeof year !== 'number' || !Number.isInteger(year) || year < 1900 || year > 2100) {
      throw Error('INVALID_API_PLACAS_SCHEMA');
    }

    const color = optionalLabel(data?.cor);
    const fuel = optionalLabel(data?.combustivel);
    const city = optionalLabel(data?.municipio);
    const uf = optionalLabel(data?.uf)?.toUpperCase();
    const state = uf && /^[A-Z]{2}$/.test(uf) ? uf : undefined;
    const identification = color || fuel || city || state ? {
      ...(color && { color }), ...(fuel && { fuel }), ...(city && { city }), ...(state && { state }),
    } : undefined;
    return {plate,make,model,year,...(identification && { identification })};
  }
}

export function apiPlacasPreviewBinding(env:Environment = process.env) {
  const token = env.API_PLACAS_TOKEN?.trim();
  const costCents = positiveCents(env.API_PLACAS_LOOKUP_COST_CENTS);
  if (env.API_PLACAS_COMMERCIAL_APPROVED !== 'true' || !token || !validToken(token) || !costCents) return;
  return {code:'apiplacas',costCents,provider:new ApiPlacas(token)} as const;
}
