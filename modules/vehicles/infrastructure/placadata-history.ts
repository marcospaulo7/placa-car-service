import { checkPlacadataBalance } from './placadata-billing.ts';
import type {HistoryProvider,HistoryReport,Evidence} from '../domain/history-provider';
import {parsePlacadataVehicle} from '../../consultations/infrastructure/placadata.ts';
import {normalizePlate} from '../domain/plate.ts';
import {parsePlacadataCommercialReport} from './placadata-commercial-report.ts';

const categoryByType = new Map<string,'auction'|'accident'|'theft'|'restrictions'>([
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
  private readonly completeCost?:number;

  constructor(key:string,cost:number,transport:typeof fetch = fetch, completeCost?:number) {
    this.key = key;
    this.cost = cost;
    this.transport = transport;
    this.completeCost = completeCost;
  }

  quoteCents(product:'provenance'|'complete', options?: { includesRecall: boolean }) {
    if (options?.includesRecall) throw Error('RECALL_NOT_SUPPORTED');
    if (product === 'complete') {
      if (this.completeCost === undefined) throw Error('DETAILED_HISTORY_NOT_SUPPORTED');
      return this.completeCost;
    }
    return this.cost;
  }

  async lookup(plate:string,product:'provenance'|'complete',_requestId:string):Promise<HistoryReport> {
    const cost = this.quoteCents(product);
    if (!this.key || this.key.startsWith('PLACEHOLDER') || !Number.isSafeInteger(cost) || cost <= 0) {
      throw Error('PROVIDER_NOT_CONFIGURED');
    }
    const normalizedPlate = normalizePlate(plate);
    const raw = await this.fetchPlate(normalizedPlate, product === 'complete' ? 'placa,ficha' : 'placa');
    if (typeof raw?.placa !== 'string' || normalizePlate(raw.placa) !== normalizedPlate) {
      throw Error('PLATE_MISMATCH');
    }
    const report = parseEvidence(raw.restricoes?.itens);
    if (product !== 'complete') {
      try {
        const { make, model, year } = parsePlacadataVehicle(raw, normalizedPlate, true);
        return { ...report, vehicleIdentity: { plate: normalizedPlate, make, model, year, source: 'placadata' } };
      } catch {
        return report;
      }
    }

    const { make, model, year, technical, fipe } = parsePlacadataVehicle(raw, normalizedPlate, true);
    if (!fipe.length && !Object.keys(technical).length) throw Error('COMPLETE_DETAILS_UNAVAILABLE');
    return { ...report, vehicleDetails: { plate: normalizedPlate, make, model, year, technical, fipe } };
  }

  async lookupCommercial(plate: string, chassisApproved: boolean) {
    if (!this.key || this.key.startsWith('PLACEHOLDER') || !Number.isSafeInteger(this.cost) || this.cost <= 0) {
      throw Error('PROVIDER_NOT_CONFIGURED');
    }
    const normalizedPlate = normalizePlate(plate);
    return parsePlacadataCommercialReport(await this.fetchPlate(normalizedPlate, 'placa,ficha'), normalizedPlate, chassisApproved);
  }

  private async fetchPlate(normalizedPlate: string, fields: 'placa' | 'placa,ficha') {
    const url = new URL('https://api.placadata.com/veiculo/' + normalizedPlate);
    url.searchParams.set('campos', fields);
    const response = await this.transport(url, {
      headers: { 'x-api-key': this.key },
      signal: AbortSignal.timeout(10000),
      redirect: 'error',
      cache: 'no-store',
    });
    await checkPlacadataBalance(response);
    if (!response.ok) throw Error('HISTORY_PROVIDER_ERROR');
    return response.json();
  }
}
