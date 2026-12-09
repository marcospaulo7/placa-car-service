import type {HistoryProvider,HistoryReport,Evidence} from '../domain/history-provider';
import {normalizePlate} from '../domain/plate';
const plans={provenance:['leilao','sinistro'],complete:['leilao_completo','roubo_furto','gravame']};
export class CredProHistory implements HistoryProvider{
 constructor(private key:string,private caps:{provenance:number;complete:number},private transport:typeof fetch=fetch,private sleep=(ms:number)=>new Promise<void>(r=>setTimeout(r,ms))){}
 quoteCents(product:'provenance'|'complete'){return this.caps[product];}
 private async request(path:string,body?:unknown){
 if(!this.key||this.key.startsWith('PLACEHOLDER'))throw Error('PROVIDER_DISABLED');
 const response=await this.transport('https://cred-pro.com/v1/pesquisas'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+this.key,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(10000),redirect:'error',cache:'no-store'});
 if(!response.ok)throw Error('CREDPRO_ERROR');
 return response.json();
 }
 async lookup(plate:string,product:'provenance'|'complete',requestId:string):Promise<HistoryReport>{
 const items=plans[product],cap=this.quoteCents(product);
 if(!Number.isSafeInteger(cap)||cap<=0)throw Error('INVALID_COST_CAP');
 const catalog=await this.request('/itens');
 let cost=0;
 for(const item of items){const entry=catalog.itens?.find((x:any)=>x.codigo===item);if(typeof entry?.preco!=='number'||entry.preco<=0)throw Error('INVALID_CATALOG');cost+=Math.round(entry.preco*100);}
 if(cost>cap)throw Error('COST_EXCEEDED');
 const started=await this.request('',{placa:normalizePlate(plate),itens:items});
 if(!Number.isSafeInteger(started.pesquisa_id)||started.pesquisa_id<=0)throw Error('INVALID_RESEARCH_ID');
 let result;
 for(let i=0;i<24;i++){await this.sleep(4000);result=await this.request('/'+started.pesquisa_id);if(result.status==='concluido')break;if(result.status==='erro')throw Error('RESEARCH_FAILED');}
 if(result?.status!=='concluido'||!Array.isArray(result.resultados))throw Error('RESEARCH_PENDING_REVIEW');
 // Vendor returns variable raw schemas. Only explicit structured occurrence arrays are interpreted.
 const evidence=(item:string,section:string):Evidence=>{
 const row=result.resultados.find((x:any)=>x.item===item);
 const records=row?.dados?.dados?.VEICULAR?.[section]?.OCORRENCIAS;
 if(!row||row.erro||!Array.isArray(records))return {status:'unavailable',source:'credpro'};
 return {status:records.length?'found':'not_found',source:'credpro',details:{occurrenceCount:records.length}};
 };
 return {auction:evidence(product==='complete'?'leilao_completo':'leilao','LEILAO'),accident:evidence(product==='complete'?'leilao_completo':'sinistro','SINISTRO'),theft:evidence('roubo_furto','ROUBOFURTO'),restrictions:evidence('gravame','GRAVAME')};
 }
}
