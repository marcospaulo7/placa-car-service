import type {HistoryProvider,HistoryReport,Evidence} from '../domain/history-provider';
import {normalizePlate} from '../domain/plate.ts';

const categoryByType = new Map<string,keyof HistoryReport>([
  ['leilao','auction'],
  ['sinistro','accident'],
  ['roubo','theft'],
  ['furto','theft'],
  ['restricao','restrictions'],
  ['alienacao','restrictions'],
  ['alienacao fiduciaria','restrictions'],
  ['gravame','restrictions']
]);

function parseEvidence(items:unknown):HistoryReport {
  const counts = {auction:0,accident:0,theft:0,restrictions:0};
  if (Array.isArray(items)) {
    for (const item of items) {
      if (typeof item?.tipo !== 'string') continue;
      const type = item.tipo.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
      const category = categoryByType.get(type);
      // The public example confirms this exact type and status. Other status values are unverified.
      const documentedActiveLien = type === 'alienacao fiduciaria'
        && typeof item.status === 'string' && item.status.trim().toLowerCase() === 'ativa';
      if (category && (item.status == null || documentedActiveLien)) counts[category]++;
    }
  }

  const evidence = (occurrenceCount:number):Evidence => occurrenceCount > 0
    ? {status:'found',source:'placadata',details:{occurrenceCount}}
    : {status:'unavailable',source:'placadata'};
  return {
    auction:evidence(counts.auction),
    accident:evidence(counts.accident),
    theft:evidence(counts.theft),
    restrictions:evidence(counts.restrictions)
  };
}

export class PlacadataHistory implements HistoryProvider {
  private readonly key:string;
  private readonly cost:number;
  private readonly transport:typeof fetch;

  constructor(key:string,cost:number,transport:typeof fetch = fetch) {
    this.key = key;
    this.cost = cost;
    this.transport = transport;
  }

  quoteCents(product:'provenance'|'complete') {
    if (product === 'complete') throw Error('DETAILED_HISTORY_NOT_SUPPORTED');
    return this.cost;
  }

  async lookup(plate:string,product:'provenance'|'complete',_requestId:string):Promise<HistoryReport> {
    const cost = this.quoteCents(product);
    if (!this.key || this.key.startsWith('PLACEHOLDER') || !Number.isSafeInteger(cost) || cost <= 0) {
      throw Error('PROVIDER_NOT_CONFIGURED');
    }
    const normalizedPlate = normalizePlate(plate);
    const response = await this.transport('https://api.placadata.com/veiculo/'+normalizedPlate,{
      headers:{'x-api-key':this.key},
      signal:AbortSignal.timeout(10000),
      redirect:'error',
      cache:'no-store'
    });
    if (!response.ok) throw Error('HISTORY_PROVIDER_ERROR');

    const raw = await response.json();
    if (typeof raw?.placa !== 'string' || normalizePlate(raw.placa) !== normalizedPlate) {
      throw Error('PLATE_MISMATCH');
    }
    return parseEvidence(raw.restricoes?.itens);
  }
}
