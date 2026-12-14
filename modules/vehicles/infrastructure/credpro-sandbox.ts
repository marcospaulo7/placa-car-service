const items = [
  'placa_basica', 'bin_nacional', 'bin_estadual', 'leilao', 'leilao_completo',
  'foto_leilao', 'sinistro', 'roubo_furto', 'recall', 'gravame', 'renajud', 'renainf',
] as const;

export type SandboxItem = typeof items[number];
export const sandboxItems = items;

type Environment = Readonly<Record<string,string|undefined>>;
type RecordValue = Record<string,unknown>;
const fixtures = {positive:'ABC1D29',negative:'ABC1D23'} as const;

function record(value:unknown):RecordValue {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as RecordValue : {};
}

function sandboxToken(env:Environment) {
  const key = env.CREDPRO_SANDBOX_API_KEY;
  if (env.CREDPRO_MODE !== 'sandbox' || env.FEATURE_CREDPRO_SANDBOX_ENABLED !== 'true' ||
      env.FEATURE_CREDPRO_LIVE_ENABLED !== 'false' || !key || !/^cpk_test_[A-Za-z0-9_-]+$/.test(key)) {
    throw Error('CREDPRO_SANDBOX_DISABLED');
  }
  return key;
}

export function createCredProSandbox(env:Environment = process.env,transport:typeof fetch = fetch) {
  const token = sandboxToken(env);
  async function request(path:string,httpStatus:number,body?:{placa:string;itens:SandboxItem[]}) {
    const response = await transport('https://cred-pro.com/v1'+path,{
      method:body ? 'POST' : 'GET',
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:body ? JSON.stringify(body) : undefined,
      redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000),
    });
    if (response.status !== httpStatus) throw Error('CREDPRO_SANDBOX_HTTP_'+response.status);
    const payload = record(await response.json());
    if (payload.sandbox !== true) throw Error('CREDPRO_SANDBOX_UNCONFIRMED');
    return payload;
  }

  return {
    async catalog() {
      const payload = await request('/pesquisas/itens',200);
      if (!Array.isArray(payload.itens)) throw Error('CREDPRO_SANDBOX_INVALID_CATALOG');
      return items.flatMap(code=>{
        const entries = payload.itens as unknown[];
        const matches = entries.map(record).filter(row=>row.codigo === code);
        if (matches.length !== 1) return [];
        const entry = matches[0];
        const price = typeof entry.preco === 'number' ? Math.round(entry.preco * 100) : undefined;
        return [{
          code,
          catalogPriceCents:price !== undefined && Number.isSafeInteger(price) &&
            price >= 0 && price / 100 === entry.preco ? price : undefined,
          plateOnly:entry.placa_obrigatoria === true &&
            Array.isArray(entry.campos_extras) && entry.campos_extras.length === 0,
        }];
      });
    },
    async vehicle(fixture:keyof typeof fixtures) {
      const plate = fixtures[fixture];
      if (!plate) throw Error('CREDPRO_SANDBOX_INVALID_SCENARIO');
      const payload = await request('/veiculos/'+plate,200);
      if (payload.placa !== plate || typeof payload.encontrado !== 'boolean') throw Error('CREDPRO_SANDBOX_INVALID_VEHICLE');
      const data = record(payload.veiculo);
      return {sandbox:true,found:payload.encontrado,make:typeof data.marca === 'string',
        model:typeof data.modelo === 'string',year:Number.isInteger(data.ano_modelo),
        fipe:typeof data.fipe_value === 'number'};
    },
    async start(item:SandboxItem,fixture:keyof typeof fixtures) {
      const plate = fixtures[fixture];
      if (!items.includes(item) || !plate) throw Error('CREDPRO_SANDBOX_INVALID_SCENARIO');
      const available = await this.catalog();
      if (!available.some(entry=>entry.code === item && entry.plateOnly)) throw Error('CREDPRO_SANDBOX_ITEM_UNVERIFIED');
      const payload = await request('/pesquisas',202,{placa:plate,itens:[item]});
      if (typeof payload.pesquisa_id !== 'number' || !Number.isSafeInteger(payload.pesquisa_id) ||
          payload.pesquisa_id <= 0 || payload.placa !== plate || payload.status !== 'processando' ||
          payload.valor_cobrado !== 0) throw Error('CREDPRO_SANDBOX_INVALID_RESEARCH');
      return payload.pesquisa_id;
    },
    async status(id:number,item:SandboxItem,fixture:keyof typeof fixtures) {
      const plate = fixtures[fixture];
      if (!Number.isSafeInteger(id) || id <= 0 || !items.includes(item) || !plate) {
        throw Error('CREDPRO_SANDBOX_INVALID_SCENARIO');
      }
      const payload = await request('/pesquisas/'+id,200);
      if (payload.pesquisa_id !== id || payload.placa !== plate ||
          !Array.isArray(payload.itens) || !payload.itens.includes(item) ||
          payload.valor_cobrado !== 0 ||
          (payload.status !== 'processando' && payload.status !== 'concluido' && payload.status !== 'erro')) {
        throw Error('CREDPRO_SANDBOX_INVALID_RESEARCH');
      }
      const rows = Array.isArray(payload.resultados) ? payload.resultados.map(record) : [];
      const row = rows.find(row=>row.item === item);
      const data = record(row?.dados);
      const nested = record(data.dados);
      const section = record(nested.VEICULAR ?? data.VEICULAR);
      const documentedBlocks = ['GRAVAME','HISTORICO_ROUBO_FURTO','LEILAO_CONJUGADO','INDICIO_SINISTRO',
        'INDICIO_SINISTRO_CONJUGADO','RENAJUD','RENAINF','BIN_NACIONAL','BIN_ESTADUAL'];
      return {sandbox:true,status:payload.status,item,returned:row !== undefined,failed:Boolean(row?.erro),
        blocks:documentedBlocks.filter(name=>Object.hasOwn(section,name)),
        recallMessage: item === 'recall' && typeof data.msg === 'string',
        arrayData: Array.isArray(row?.dados) || Array.isArray(data.dados)};
    },
  };
}
