import type {HistoryProvider,HistoryReport,Evidence} from '../domain/history-provider';
import {normalizePlate} from '../domain/plate.ts';

const lookupTimeoutMs = 240_000;
const requestTimeoutMs = 10_000;
const pollingIntervalMs = 4_000;

const plans = {
  provenance:['leilao','sinistro'],
  complete:['leilao_completo','roubo_furto','gravame']
};

function asRecord(value:unknown):Record<string,unknown>|undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  return value as Record<string,unknown>;
}

function catalogCost(payload:unknown,items:readonly string[],cap:number) {
  const catalog = asRecord(payload)?.itens;
  if (!Array.isArray(catalog)) throw Error('INVALID_CATALOG');

  let total = 0;
  for (const item of items) {
    const matches = catalog.map(asRecord).filter(entry=>entry?.codigo === item);
    const price = matches[0]?.preco;
    if (matches.length !== 1 || typeof price !== 'number') throw Error('INVALID_CATALOG');
    const cents = Math.round(price * 100);
    if (!Number.isSafeInteger(cents) || cents <= 0 || cents / 100 !== price) {
      throw Error('INVALID_CATALOG');
    }
    if (cents > cap - total) throw Error('COST_EXCEEDED');
    total += cents;
  }
}

function parseEvidence(results:unknown[],item:string,section:string):Evidence {
  const unavailable = {status:'unavailable',source:'credpro'} as const;
  const rows = results.map(asRecord).filter(row=>row?.item === item);
  const row = rows[0];
  if (rows.length !== 1 || !row || row.erro) return unavailable;

  const data = asRecord(asRecord(row.dados)?.dados);
  const vehicle = asRecord(data?.VEICULAR);
  const records = asRecord(vehicle?.[section])?.OCORRENCIAS;
  if (!Array.isArray(records) || records.some(entry=>{
    const occurrence = asRecord(entry);
    return !occurrence || Object.keys(occurrence).length === 0;
  })) return unavailable;

  return {
    status:records.length > 0 ? 'found' : 'not_found',
    source:'credpro',
    details:{occurrenceCount:records.length}
  };
}

export class CredProHistory implements HistoryProvider {
  private readonly key:string;
  private readonly caps:{provenance:number;complete:number};
  private readonly transport:typeof fetch;
  private readonly sleep:(ms:number)=>Promise<void>;
  private readonly now:()=>number;

  constructor(
    key:string,
    caps:{provenance:number;complete:number},
    transport:typeof fetch = fetch,
    sleep = (ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms)),
    now = ()=>performance.now()
  ) {
    this.key = key;
    this.caps = caps;
    this.transport = transport;
    this.sleep = sleep;
    this.now = now;
  }

  quoteCents(product:'provenance'|'complete') {
    return this.caps[product];
  }

  private async request(path:string,deadline:number,body?:unknown):Promise<unknown> {
    const remaining = Math.floor(deadline - this.now());
    if (remaining < 1) throw Error('RESEARCH_PENDING_REVIEW');
    if (!this.key || this.key.startsWith('PLACEHOLDER')) throw Error('PROVIDER_DISABLED');
    const response = await this.transport('https://cred-pro.com/v1/pesquisas'+path,{
      method:body ? 'POST' : 'GET',
      headers:{Authorization:'Bearer '+this.key,'Content-Type':'application/json'},
      body:body ? JSON.stringify(body) : undefined,
      signal:AbortSignal.timeout(Math.min(remaining,requestTimeoutMs)),
      redirect:'error',
      cache:'no-store'
    });
    if (!response.ok) throw Error('CREDPRO_ERROR');
    return response.json();
  }

  async lookup(plate:string,product:'provenance'|'complete',_requestId:string):Promise<HistoryReport> {
    const normalizedPlate = normalizePlate(plate);
    const items = plans[product];
    const cap = this.quoteCents(product);
    if (!Number.isSafeInteger(cap) || cap <= 0) throw Error('INVALID_COST_CAP');
    const deadline = this.now() + lookupTimeoutMs;
    catalogCost(await this.request('/itens',deadline),items,cap);

    const started = asRecord(await this.request('',deadline,{placa:normalizedPlate,itens:items}));
    const researchId = started?.pesquisa_id;
    if (typeof researchId !== 'number' || !Number.isSafeInteger(researchId) || researchId <= 0) {
      throw Error('INVALID_RESEARCH_ID');
    }

    let result:Record<string,unknown>|undefined;
    for (let attempt = 0;attempt < 24;attempt++) {
      if (deadline - this.now() <= pollingIntervalMs) throw Error('RESEARCH_PENDING_REVIEW');
      await this.sleep(pollingIntervalMs);
      result = asRecord(await this.request('/'+researchId,deadline));
      if (typeof result?.status !== 'string') throw Error('RESEARCH_PENDING_REVIEW');
      if (result.status === 'erro') throw Error('RESEARCH_FAILED');
      if (result.status === 'concluido') break;
    }
    if (result?.status !== 'concluido' || !Array.isArray(result.resultados)) {
      throw Error('RESEARCH_PENDING_REVIEW');
    }

    const records = result.resultados.filter(entry=>{
      const item = asRecord(entry)?.item;
      return typeof item === 'string' && items.includes(item);
    });
    return {
      auction:parseEvidence(records,product === 'complete' ? 'leilao_completo' : 'leilao','LEILAO'),
      accident:parseEvidence(records,product === 'complete' ? 'leilao_completo' : 'sinistro','SINISTRO'),
      theft:parseEvidence(records,'roubo_furto','ROUBOFURTO'),
      restrictions:parseEvidence(records,'gravame','GRAVAME')
    };
  }
}
