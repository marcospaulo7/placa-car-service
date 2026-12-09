export type EvidenceStatus='found'|'not_found'|'unavailable';
export type VehicleIdentity={plate:string;make:string;model:string;year:number;fipe?:{month:string;priceCents:number}[];technical?:Record<string,string>};
export interface VehicleProvider{identify(plate:string):Promise<VehicleIdentity|null>;}
export type VehicleProviderBinding={provider:VehicleProvider;costCents:number;code:string};
