import type {compareListings} from './market-comparison';
export type EvidenceStatus='found'|'not_found'|'unavailable';
export type VehicleIdentity={plate:string;make:string;model:string;year:number;manufactureYear?:number;identification?:{color?:string;fuel?:string;city?:string;state?:string};modelKey?:string;market?:ReturnType<typeof compareListings>;fipe?:{month:string;priceCents:number}[];fipeReference?:{priceCents:number;source:'credpro'};technical?:Record<string,string>};
export interface VehicleProvider{identify(plate:string):Promise<VehicleIdentity|null>;}
export type VehicleProviderBinding={provider:VehicleProvider;costCents:number;code:string};
