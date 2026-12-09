import type {VehicleProviderBinding} from '../domain/provider';
import {Placadata} from './placadata';
type Factory=()=>VehicleProviderBinding;
const factories:Readonly<Record<string,Factory>>=Object.freeze({
 placadata:()=>{
 const key=process.env.PLACADATA_API_KEY||'';
 const costCents=Number(process.env.PLACADATA_PLATE_LOOKUP_COST_CENTS);
 if(!key||key.startsWith('PLACEHOLDER')||!Number.isSafeInteger(costCents)||costCents<=0)throw Error('PROVIDER_NOT_CONFIGURED');
 return {provider:new Placadata(key,true),costCents,code:'placadata'};
 }
});
export function resolveVehicleProvider():VehicleProviderBinding{
 if(process.env.OWNER_LOOKUP_ENABLED!=='true')throw Error('PROVIDER_DISABLED');
 const code=process.env.VEHICLE_PROVIDER||'';
 if(!Object.hasOwn(factories,code))throw Error('UNKNOWN_PROVIDER');
 return factories[code]();
}
