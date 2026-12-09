import type { VehicleIdentity, VehicleProvider } from '../domain/provider';
import { normalizePlate } from '../../vehicles/domain/plate.ts';

export class CredProVehicle implements VehicleProvider {
  private readonly key: string;
  private readonly transport: typeof fetch;

  constructor(key: string, transport: typeof fetch = fetch) {
    this.key = key;
    this.transport = transport;
  }

  async identify(input: string): Promise<VehicleIdentity | null> {
    if (!this.key || /^PLACEHOLDER/i.test(this.key) || this.key.startsWith('cpk_test_')) {
      throw Error('PROVIDER_DISABLED');
    }
    const plate = normalizePlate(input);
    const response = await this.transport(new URL('/v1/veiculos/' + plate, 'https://cred-pro.com'), {
      headers: { Authorization: 'Bearer ' + this.key },
      signal: AbortSignal.timeout(10000),
      redirect: 'error',
      cache: 'no-store',
    });
    if (response.status === 404) return null;
    if (!response.ok) throw Error('PROVIDER_ERROR');

    const payload = await response.json();
    if (payload?.sandbox === true) throw Error('SIMULATED_VEHICLE_NOT_ALLOWED');
    if (typeof payload?.placa !== 'string' || normalizePlate(payload.placa) !== plate) {
      throw Error('PLATE_MISMATCH');
    }
    if (payload.encontrado === false) return null;
    const vehicle = payload.veiculo;
    const make = typeof vehicle?.marca === 'string' ? vehicle.marca.trim().slice(0, 200) : '';
    const model = typeof vehicle?.modelo === 'string' ? vehicle.modelo.trim().slice(0, 200) : '';
    const year = vehicle?.ano_modelo;
    if (payload.encontrado !== true || !make || !model || !Number.isInteger(year) || year < 1900 || year > 2100) {
      throw Error('INVALID_PROVIDER_SCHEMA');
    }

    // This endpoint returns a single reference without a calendar month.
    const value = vehicle.fipe_value;
    const cents = typeof value === 'number' ? Math.round(value * 100) : 0;
    const reference = Number.isSafeInteger(cents) && cents > 0 && cents / 100 === value
      ? { priceCents: cents, source: 'credpro' as const }
      : undefined;
    return { plate, make, model, year, ...(reference ? { fipeReference: reference } : {}) };
  }
}
