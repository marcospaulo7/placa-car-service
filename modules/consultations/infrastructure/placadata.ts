import type {VehicleProvider,VehicleIdentity} from '../domain/provider';
import {normalizePlate} from '../../vehicles/domain/plate';
export type EnrichedVehicle=VehicleIdentity & {fipe:{month:string;priceCents:number}[];technical:Record<string,string>};
export function parsePrice(value:unknown):number|null{
 if(typeof value!=='string'||!/^R\$\s*\d{1,3}(?:\.\d{3})*,\d{2}$|^R\$\s*\d+,\d{2}$/.test(value))return null;
 const cents=Number(value.replace(/[^0-9]/g,''));return Number.isSafeInteger(cents)&&cents>0?cents:null;
}
export class Placadata implements VehicleProvider{
 constructor(private key:string,private enabled:boolean,private transport:typeof fetch=fetch){}
 async identify(input:string):Promise<EnrichedVehicle|null>{
 if(!this.enabled||!this.key||this.key.startsWith('PLACEHOLDER'))throw Error('PROVIDER_DISABLED');
 const plate=normalizePlate(input);
 const url=new URL('https://api.placadata.com/veiculo/'+plate);url.searchParams.set('campos','placa,ficha,fipe');
 const response=await this.transport(url,{headers:{'x-api-key':this.key},signal:AbortSignal.timeout(10000),cache:'no-store',redirect:'error'});
 if(response.status===404)return null;
 if(!response.ok)throw Error('PROVIDER_ERROR');
 const raw=await response.json();
 const identity=raw.fipeBrasil;
 if(!identity||typeof identity.marca!=='string'||!identity.marca.trim()||typeof identity.modelo!=='string'||!identity.modelo.trim())throw Error('INVALID_PROVIDER_SCHEMA');
 const year=Number(identity.ano);if(!Number.isInteger(year)||year<1900||year>2100)throw Error('INVALID_PROVIDER_SCHEMA');
 if(raw.placa&&normalizePlate(raw.placa)!==plate)throw Error('PLATE_MISMATCH');
 const ficha=raw.fichaCompleta;
 const technical:Record<string,string>={};
 for(const k of ['potencia','cilindrada','combustivel','cambio','transmissao','consumo','torque'])if(typeof ficha?.especificacoes?.[k]==='string')technical[k]=ficha.especificacoes[k].slice(0,200);
 const fipe:{month:string;priceCents:number}[]=[];
 for(const row of Array.isArray(ficha?.historicoFipe)?ficha.historicoFipe.slice(0,120):[]){
 const cents=parsePrice(row?.valor);if(cents&&typeof row.mesAno==='string'&&/^(0[1-9]|1[0-2])\/\d{4}$/.test(row.mesAno))fipe.push({month:row.mesAno,priceCents:cents});
 }
 const modelKey=typeof identity.versao==='string'&&identity.versao.trim()?[identity.marca,identity.modelo,identity.versao].join('|'):undefined;
 return {plate,make:identity.marca,model:identity.modelo,year,technical,fipe,modelKey};
 }
}
