import { liveProvenanceResult } from '../../jobs/domain/commercial-research.ts';
import type { ProductionResearchAdapter } from '../../jobs/infrastructure/commercial-report-components.ts';

const allowed = new Set(['gravame','roubo_furto','leilao','leilao_completo','sinistro','recall','renajud']);
type Env = Readonly<Record<string,string|undefined>>;
type Row = Record<string,unknown>;
type Evidence = 'found' | 'not_found' | 'unavailable';
const obj = (v:unknown):Row => v && typeof v === 'object' && !Array.isArray(v) ? v as Row : {};
const count = (v:unknown):Evidence => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : NaN;
  return Number.isSafeInteger(n) && n >= 0 ? n === 0 ? 'not_found' : 'found' : 'unavailable';
};
const flag = (v:unknown):Evidence => v === '1' || v === 1 ? 'found' : v === '0' || v === 0 ? 'not_found' : 'unavailable';
const cents = (v:unknown) => typeof v === 'number' && Number.isSafeInteger(Math.round(v*100)) &&
  v >= 0 && Math.round(v*100)/100 === v ? Math.round(v*100) : undefined;
const sameItems = (a:unknown,b:readonly string[]) => Array.isArray(a) && a.length === b.length &&
  new Set(a).size === a.length && b.every(item => a.includes(item));
const validItems = (items:readonly string[]) => items.length > 0 && new Set(items).size === items.length &&
  items.every(item=>allowed.has(item)) && !(items.includes('leilao') && items.includes('leilao_completo'));

export function credProLiveConfiguration(env:Env = process.env) {
  const key = env.CREDPRO_API_KEY;
  if (env.CREDPRO_MODE !== 'live' || env.FEATURE_CREDPRO_LIVE_ENABLED !== 'true' ||
      env.COMMERCIAL_V2_CREDPRO_TERMS_APPROVED !== 'true' ||
      !key || !/^cpk_live_[A-Za-z0-9_-]+$/.test(key)) return;
  return {key};
}

// Only the documented categorical fields survive. Missing and contradictory evidence are not negatives.
export function projectCredProResearch(plate:string,items:readonly string[],raw:unknown) {
  const rows = Array.isArray(raw) ? raw.map(obj) : [];
  const output:Record<string,unknown> = {environment:'production',plate};
  const merge = (name:string,value:Evidence) => {
    const previous = output[name];
    if (previous === undefined || previous === 'unavailable') output[name] = value;
    else if (value !== 'unavailable' && previous !== value) output[name] = 'unavailable';
  };
  for (const item of items) {
    const matches = rows.filter(row=>row.item === item);
    const row = matches.length === 1 ? matches[0] : {};
    const data = row.erro === null ? obj(row.dados) : {};
    const nested = obj(data.dados);
    const section = obj(nested.VEICULAR ?? data.VEICULAR);
    if (item === 'gravame') {
      const occurrences = obj(section.GRAVAME).OCORRENCIAS;
      merge('lien', Array.isArray(occurrences) ? occurrences.length ? 'found' : 'not_found' : 'unavailable');
    } else if (item === 'roubo_furto') {
      merge('theft',flag(obj(obj(section.HISTORICO_ROUBO_FURTO).INDICADOR).HOUVE_DECLARACAO_DE_ROUBO_FURTO));
    } else if (item === 'leilao' || item === 'leilao_completo') {
      merge('auction',count(obj(section.LEILAO_CONJUGADO).QUANTIDADE_OCORRENCIAS));
      if (item === 'leilao_completo') merge('accident',flag(obj(section.INDICIO_SINISTRO).EXISTE_OCORRENCIA));
    } else if (item === 'sinistro') {
      const entries = obj(section.INDICIO_SINISTRO_CONJUGADO).OCORRENCIAS;
      const states = Array.isArray(entries) ? entries.map(entry=>flag(obj(entry).EXISTE_OCORRENCIA)) : [];
      merge('accident',states.includes('found') ? 'found' : states.length && states.every(state=>state==='not_found') ? 'not_found' : 'unavailable');
    } else if (item === 'renajud') {
      merge('judicialRestriction',count(obj(section.RENAJUD).QUANTIDADE_OCORRENCIAS));
    } else if (item === 'recall') {
      const entries = Array.isArray(row.dados) && row.erro === null ? row.dados : Array.isArray(data.dados) ? data.dados : undefined;
      // The documentation identifies a message for a negative recall; unknown messages remain unavailable.
      const message = typeof data.msg === 'string' ? data.msg.trim() : '';
      merge('recall',entries?.length ? 'found' : /^(nenhum recall (encontrado|pendente)|não há recall pendente)\.?$/i.test(message) ? 'not_found' : 'unavailable');
    }
  }
  return liveProvenanceResult.parse(output);
}

export function createCredProLive(env:Env = process.env,transport:typeof fetch = fetch):ProductionResearchAdapter {
  const config = credProLiveConfiguration(env);
  if (!config) throw Error('CREDPRO_LIVE_DISABLED');
  const {key} = config;
  async function request(path:string,body?:unknown) {
    return transport('https://cred-pro.com/v1'+path,{
      method:body === undefined ? 'GET' : 'POST',
      headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:body === undefined ? undefined : JSON.stringify(body),
      redirect:'error', cache:'no-store', signal:AbortSignal.timeout(15000),
    });
  }
  return {
    provider:'credpro', environment:'production',
    async create(plate,items,_operationId,reservedCostCents) {
      if (!validItems(items) || !Number.isSafeInteger(reservedCostCents) || reservedCostCents <= 0) throw Error('CREDPRO_INVALID_RESERVATION');
      const catalogResponse = await request('/pesquisas/itens');
      if (catalogResponse.status !== 200) throw Error('CREDPRO_CATALOG_UNAVAILABLE');
      const catalog = obj(await catalogResponse.json());
      if (catalog.sandbox !== false || !Array.isArray(catalog.itens)) throw Error('CREDPRO_WRONG_ENVIRONMENT');
      const entries = catalog.itens.map(obj);
      let total = 0;
      for (const item of items) {
        const matches = entries.filter(entry=>entry.codigo===item);
        const row = matches[0];
        const price = cents(row?.preco);
        if (matches.length !== 1 || row.placa_obrigatoria !== true ||
            !Array.isArray(row.campos_extras) || row.campos_extras.length || price === undefined || price <= 0) {
          throw Error('CREDPRO_CATALOG_ITEM_UNAVAILABLE');
        }
        total += price;
      }
      if (!Number.isSafeInteger(total) || total > reservedCostCents) {
        return {kind:'failed',charge:{outcome:'failed',chargeState:'not_charged',confirmedCostCents:0}};
      }
      if ((cents(catalog.saldo_reais) ?? -1) < total) {
        return {kind:'failed',charge:{outcome:'insufficient_balance',chargeState:'not_charged',confirmedCostCents:0}};
      }
      const response = await request('/pesquisas',{placa:plate,itens:items});
      if ([402,409,422,429].includes(response.status)) {
        return {kind:'failed',charge:{outcome:response.status===402?'insufficient_balance':'failed',
          chargeState:'not_charged',confirmedCostCents:0,httpStatus:response.status}};
      }
      if (response.status !== 202) throw Error('CREDPRO_CREATE_UNCERTAIN');
      const receipt = obj(await response.json());
      const id = receipt.pesquisa_id;
      const charged = cents(receipt.valor_cobrado);
      if (receipt.sandbox !== false || receipt.placa !== plate || !sameItems(receipt.itens,items) ||
          receipt.status !== 'processando' || typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0 ||
          charged === undefined || charged > reservedCostCents) throw Error('CREDPRO_CREATE_UNCERTAIN');
      return {kind:'submitted',reference:String(id)};
    },
    async poll(reference,plate,items,reservedCostCents) {
      const id = Number(reference);
      if (!/^[1-9]\d*$/.test(reference) || !Number.isSafeInteger(id) || !validItems(items)) throw Error('CREDPRO_INVALID_REFERENCE');
      const response = await request('/pesquisas/'+reference);
      if (response.status !== 200) throw Error('CREDPRO_POLL_UNAVAILABLE');
      const payload = obj(await response.json());
      if (payload.sandbox !== false || payload.pesquisa_id !== id || payload.placa !== plate || !sameItems(payload.itens,items)) throw Error('CREDPRO_WRONG_RESEARCH');
      if (payload.status === 'processando') return {kind:'pending'};
      const amount = cents(payload.valor_cobrado);
      const rows = Array.isArray(payload.resultados) ? payload.resultados.map(obj) : [];
      if (payload.status !== 'concluido' || amount === undefined || amount > reservedCostCents ||
          !items.every(item=>rows.filter(row=>row.item===item && row.erro===null).length===1 && rows.filter(row=>row.item===item).length===1)) {
        return {kind:'failed',charge:{outcome:'uncertain',chargeState:'uncertain'}};
      }
      const result = projectCredProResearch(plate,items,rows);
      if (!Object.entries(result).some(([name,value])=>name!=='environment' && name!=='plate' && (value==='found'||value==='not_found'))) {
        return {kind:'failed',charge:{outcome:'failed',chargeState:'confirmed',confirmedCostCents:amount}};
      }
      return {kind:'ready',payload:result,charge:{outcome:'succeeded',chargeState:'confirmed',confirmedCostCents:amount}};
    },
  };
}
