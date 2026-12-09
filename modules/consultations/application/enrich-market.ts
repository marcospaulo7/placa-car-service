import type {VehicleIdentity} from '../domain/provider';
import type {ListingProvider} from '../domain/listing-provider';
import {marketComparison} from './market';
import {reserveMarket,settleMarket} from '../infrastructure/market-budget';
export type MarketBinding={provider:ListingProvider;costCents:number};
export async function enrichMarket(id:string,vehicle:VehicleIdentity,binding?:MarketBinding){
 const unavailable={status:'unavailable' as const};
 if(!binding||!vehicle.modelKey)return unavailable;
 const latest=[...(vehicle.fipe||[])].filter(x=>/^(0[1-9]|1[0-2])\/\d{4}$/.test(x.month)).sort((a,b)=>(b.month.slice(3)+b.month.slice(0,2)).localeCompare(a.month.slice(3)+a.month.slice(0,2)))[0];
 if(!latest||!Number.isSafeInteger(latest.priceCents)||latest.priceCents<=0)return unavailable;
 const key=vehicle.modelKey;
 if(key.split('|').length!==3||key.split('|').some(x=>!x.trim()))return unavailable;
 if(!await reserveMarket(id,binding.costCents))return unavailable;
 try{
 const result=await marketComparison(binding.provider,{modelKey:key,year:vehicle.year},latest.priceCents);
 await settleMarket(id,'charged');return result;
 }catch{await settleMarket(id,'uncertain');return unavailable;}
}
