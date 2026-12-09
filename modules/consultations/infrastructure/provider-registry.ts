import type { VehicleProviderBinding } from '../domain/provider';
import { vehicleLookupConfiguration } from '../application/lookup-release';
import { CredProVehicle } from './credpro-vehicle';
import { Placadata } from './placadata';

export function resolveVehicleProvider(): VehicleProviderBinding {
  const config = vehicleLookupConfiguration();
  if (!config) throw Error('PROVIDER_DISABLED');
  const { code, key, costCents } = config;
  const provider = code === 'credpro' ? new CredProVehicle(key) : new Placadata(key, true);
  return { code, costCents, provider };
}
