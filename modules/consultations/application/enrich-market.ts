import type {VehicleIdentity} from '../domain/provider';
import type {ListingProvider} from '../domain/listing-provider';
import {latestFipePrice} from '../domain/market-comparison';
import {marketComparison} from './market';
import {reserveMarket,settleMarket} from '../infrastructure/market-budget';

export type MarketBinding = {provider:ListingProvider;costCents:number};

export async function enrichMarket(id:string,vehicle:VehicleIdentity,binding?:MarketBinding) {
  const unavailable = {status:'unavailable' as const};
  const key = vehicle.modelKey;
  if (!binding || !key) return unavailable;

  const [make,model,version,...extra] = key.split('|');
  if (extra.length || !make?.trim() || !model?.trim() || !version?.trim() ||
      make !== vehicle.make || model !== vehicle.model || !Number.isInteger(vehicle.year)) return unavailable;
  const fipeCents = latestFipePrice(vehicle.fipe??[]);
  if (!fipeCents || !await reserveMarket(id,binding.costCents)) return unavailable;

  let result;
  try {
    result = await marketComparison(binding.provider,{modelKey:key,year:vehicle.year},fipeCents);
  } catch {
    await settleMarket(id,'uncertain');
    return unavailable;
  }
  await settleMarket(id,'charged');
  return result;
}
