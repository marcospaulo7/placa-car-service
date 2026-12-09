import type {HistoryProvider,HistoryReport,Evidence} from '../domain/history-provider';
import {normalizePlate} from '../domain/plate';
export class PlacadataHistory implements HistoryProvider{
 constructor(private key:string,private cost:number,private transport:typeof fetch=fetch){}
 quoteCents(product:'provenance'|'complete'){return this.cost;}
 async lookup(plate:string,product:'provenance'|'complete',requestId:string):Promise<HistoryReport>{
 if(!this.key||this.key.startsWith('PLACEHOLDER')||!Number.isSafeInteger(this.cost)||this.cost<=0)throw Error('PROVIDER_NOT_CONFIGURED');
 if(product==='complete')throw Error('DETAILED_HISTORY_NOT_SUPPORTED');
 const response=await this.transport('https://api.placadata.com/veiculo/'+normalizePlate(plate),{headers:{'x-api-key':this.key},signal:AbortSignal.timeout(10000),redirect:'error',cache:'no-store'});
 if(!response.ok)throw Error('HISTORY_PROVIDER_ERROR');
 const raw=await response.json();
 if(typeof raw.placa!=='string'||normalizePlate(raw.placa)!==normalizePlate(plate))throw Error('PLATE_MISMATCH');
 const items=raw.restricoes?.itens;
 const evidence=(pattern:RegExp):Evidence=>{
 if(!Array.isArray(items))return {status:'unavailable',source:'placadata'};
 const matches=items.filter(x=>typeof x?.tipo==='string'&&pattern.test(x.tipo.normalize('NFD').replace(/[\u0300-\u036f]/g,'')));
 return matches.length?{status:'found',source:'placadata',details:matches.map(x=>({type:String(x.tipo).slice(0,100),status:typeof x.status==='string'?x.status.slice(0,100):'unknown'}))}:{status:'unavailable',source:'placadata'};
 };
 return {auction:evidence(/leilao/i),accident:evidence(/sinistro/i),theft:evidence(/roubo|furto/i),restrictions:evidence(/restricao|alienacao|gravame/i)};
 }
}
