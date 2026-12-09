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

function itemVehicle(results: unknown[], item: string) {
  const rows = results.map(asRecord).filter(row => row?.item === item);
  const row = rows[0];
  if (rows.length !== 1 || !row || row.erro) return undefined;
  const envelope = asRecord(row.dados);
  if (envelope?.status !== undefined && envelope.status !== 'sucesso') return undefined;
  const direct = asRecord(envelope?.VEICULAR);
  const wrapped = asRecord(asRecord(envelope?.dados)?.VEICULAR);
  if (direct && wrapped) return undefined;
  return direct ?? wrapped;
}

function evidence(count?: number): Evidence {
  if (count === undefined) return { status: 'unavailable', source: 'credpro' };
  return { status: count > 0 ? 'found' : 'not_found', source: 'credpro', details: { occurrenceCount: count } };
}

function occurrenceCount(value: unknown) {
  const count = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  return typeof count === 'number' && Number.isSafeInteger(count) && count >= 0 ? count : undefined;
}

function indicator(value: unknown): number | undefined {
  if (value === '1' || value === 1) return 1;
  if (value === '0' || value === 0) return 0;
}

function reportEvidence(results: unknown[], complete: boolean): HistoryReport {
  const auction = itemVehicle(results, complete ? 'leilao_completo' : 'leilao');
  const theft = itemVehicle(results, 'roubo_furto');
  const gravame = itemVehicle(results, 'gravame');
  const liens = asRecord(gravame?.GRAVAME)?.OCORRENCIAS;
  let accidents: number | undefined;
  if (complete) {
    accidents = indicator(asRecord(auction?.INDICIO_SINISTRO)?.EXISTE_OCORRENCIA);
  } else {
    const accident = itemVehicle(results, 'sinistro');
    const rows = asRecord(accident?.INDICIO_SINISTRO_CONJUGADO)?.OCORRENCIAS;
    if (Array.isArray(rows) && rows.length) {
      const values = rows.map(row => indicator(asRecord(row)?.EXISTE_OCORRENCIA));
      if (values.every(value => value !== undefined)) accidents = values.filter(value => value === 1).length;
    }
  }
  return {
    auction: evidence(occurrenceCount(asRecord(auction?.LEILAO_CONJUGADO)?.QUANTIDADE_OCORRENCIAS)),
    accident: evidence(accidents),
    theft: evidence(indicator(
      asRecord(asRecord(theft?.HISTORICO_ROUBO_FURTO)?.INDICADOR)?.HOUVE_DECLARACAO_DE_ROUBO_FURTO,
    )),
    restrictions: evidence(Array.isArray(liens) && liens.every(row => Object.keys(asRecord(row) ?? {}).length)
      ? liens.length : undefined),
  };
}

function recallEvidence(results: unknown[]): Evidence {
  const rows = results.map(asRecord).filter(row => row?.item === 'recall');
  const row = rows[0];
  if (rows.length !== 1 || !row || row.erro) return evidence();
  const envelope = asRecord(row.dados);
  if (envelope?.status !== undefined && envelope.status !== 'sucesso') return evidence();
  const data = envelope?.dados ?? row.dados;
  if (Array.isArray(data) && data.length && data.every(item => Object.keys(asRecord(item) ?? {}).length > 0)) {
    return evidence(data.length);
  }
  const message = asRecord(data)?.msg;
  return typeof message === 'string' && /^nenhuma campanha (?:de recall )?(?:pendente|encontrada)\.?$/i.test(message.trim())
    ? evidence(0) : evidence();
}

export class CredProHistory implements HistoryProvider {
  private readonly key:string;
  private readonly caps:{provenance:number;complete?:number;includesRecall?:boolean;baseComplete?:number};
  private readonly transport:typeof fetch;
  private readonly sleep:(ms:number)=>Promise<void>;
  private readonly now:()=>number;

  constructor(
    key:string,
    caps:{provenance:number;complete?:number;includesRecall?:boolean;baseComplete?:number},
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

  quoteCents(product:'provenance'|'complete', options?: { includesRecall: boolean }) {
    const withRecall = options?.includesRecall ?? (product === 'complete' && this.caps.includesRecall === true);
    if (withRecall && (product !== 'complete' || !this.caps.includesRecall)) {
      throw Error('RECALL_NOT_CONFIGURED');
    }
    const cap = product === 'complete' && !withRecall ? this.caps.baseComplete ?? this.caps.complete : this.caps[product];
    if (cap === undefined) throw Error('HISTORY_PRODUCT_NOT_CONFIGURED');
    return cap;
  }

  private async request(path:string,deadline:number,body?:unknown):Promise<unknown> {
    const remaining = Math.floor(deadline - this.now());
    if (remaining < 1) throw Error('RESEARCH_PENDING_REVIEW');
    if (!this.key || /^PLACEHOLDER/i.test(this.key) || this.key.startsWith('cpk_test_')) throw Error('PROVIDER_DISABLED');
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

  async lookup(plate:string,product:'provenance'|'complete',_requestId:string, options?: { includesRecall: boolean }):Promise<HistoryReport> {
    const normalizedPlate = normalizePlate(plate);
    const withRecall = options?.includesRecall ?? (product === 'complete' && this.caps.includesRecall === true);
    const items = withRecall ? [...plans.complete, 'recall'] : plans[product];
    const cap = this.quoteCents(product, { includesRecall: withRecall });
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
    if (result.pesquisa_id !== researchId || result.sandbox === true ||
        typeof result.placa !== 'string' || normalizePlate(result.placa) !== normalizedPlate) {
      throw Error('RESEARCH_MISMATCH');
    }
    const report = reportEvidence(records, product === 'complete');
    return withRecall ? { ...report, recall: recallEvidence(records) } : report;
  }
}
