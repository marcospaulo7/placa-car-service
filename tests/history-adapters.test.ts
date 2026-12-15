import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CredProHistory} from '../modules/vehicles/infrastructure/credpro-history.ts';
import {PlacadataHistory} from '../modules/vehicles/infrastructure/placadata-history.ts';

const catalog = [
  {codigo:'leilao',preco:0.29},
  {codigo:'sinistro',preco:1.01}
];

test('CredPro rejects ambiguous or out-of-budget catalog prices before submitting a lookup',async()=>{
  const cases = [
    {itens:[...catalog,{codigo:'leilao',preco:0.01}]},
    {itens:[{...catalog[0],preco:0.291},catalog[1]]},
    {itens:[{...catalog[0],preco:'0.29'},catalog[1]]},
    {itens:[catalog[0],{...catalog[1],preco:1.02}]}
  ];
  for (const [index,payload] of cases.entries()) {
    const methods:string[] = [];
    const transport:typeof fetch = async (_input,options) => {
      methods.push(options?.method??'GET');
      return Response.json(payload);
    };
    const adapter = new CredProHistory('test-only',{provenance:130,complete:130},transport,async()=>{});
    const expected = index === cases.length - 1 ? /COST_EXCEEDED/ : /INVALID_CATALOG/;
    await assert.rejects(adapter.lookup('ABC1234','provenance','order-test'),expected);
    assert.deepEqual(methods,['GET']);
  }
});

const evidenceRow = (item:string,section:string,occurrences:unknown) => ({
  item,dados:{dados:{VEICULAR:{[section]:{OCORRENCIAS:occurrences}}}}
});

test('CredPro exposes aggregate evidence only for purchased items',async()=>{
  const methods:string[] = [];
  const payloads = [
    {itens:catalog},
    {pesquisa_id:42},
    {status:'concluido',pesquisa_id:42,placa:'ABC1234',resultados:[
      {item:'leilao',dados:{VEICULAR:{LEILAO_CONJUGADO:{QUANTIDADE_OCORRENCIAS:'1',OCORRENCIAS:[{syntheticPrivateField:'discard'}]}}}},
      evidenceRow('sinistro','INDICIO_SINISTRO_CONJUGADO',[{EXISTE_OCORRENCIA:'0'}]),
      evidenceRow('gravame','GRAVAME',[]),
      evidenceRow('roubo_furto','ROUBOFURTO',[{syntheticPrivateField:'discard'}]),
    ]}
  ];
  const transport:typeof fetch = async (_input,options) => {
    methods.push(options?.method??'GET');
    return Response.json(payloads.shift());
  };
  const adapter = new CredProHistory('test-only',{provenance:130,complete:130},transport,async()=>{});
  const report = await adapter.lookup('ABC1234','provenance','order-test');
  assert.deepEqual(methods,['GET','POST','GET']);
  assert.deepEqual(report.auction,{status:'found',source:'credpro',details:{occurrenceCount:1}});
  assert.deepEqual(report.accident,{status:'not_found',source:'credpro',details:{occurrenceCount:0}});
  assert.deepEqual(report.theft,{status:'unavailable',source:'credpro'});
  assert.deepEqual(report.restrictions,{status:'unavailable',source:'credpro'});
});

test('CredPro treats ambiguously repeated results and malformed occurrence rows as unavailable',async()=>{
  const payloads = [
    {itens:catalog},
    {pesquisa_id:42},
    {status:'concluido',pesquisa_id:42,placa:'ABC1234',resultados:[
      evidenceRow('leilao','LEILAO',[]),
      {item:'leilao',dados:{VEICULAR:{LEILAO_CONJUGADO:{QUANTIDADE_OCORRENCIAS:'1',OCORRENCIAS:[{syntheticPrivateField:'discard'}]}}}},
      evidenceRow('sinistro','INDICIO_SINISTRO_CONJUGADO',[null,{}])
    ]}
  ];
  const adapter = new CredProHistory(
    'test-only',{provenance:130,complete:130},async()=>Response.json(payloads.shift()),async()=>{}
  );
  const report = await adapter.lookup('ABC1234','provenance','order-test');
  assert.deepEqual(report.auction,{status:'unavailable',source:'credpro'});
  assert.deepEqual(report.accident,{status:'unavailable',source:'credpro'});
});

test('Placadata rejects ambiguous descriptions and omits all raw restriction details',async()=>{
  const transport:typeof fetch = async () => Response.json({
    placa:'ABC1234',
    restricoes:{itens:[
      {tipo:'Não consta leilão'},
      {tipo:'Roubo',status:'sem registro'},
      {tipo:' Sinístro ',syntheticPrivateField:'discard'},
      {tipo:'gravame',status:'ambiguous status'}
    ]}
  });
  const adapter = new PlacadataHistory('test-only',100,transport);
  assert.throws(()=>adapter.quoteCents('complete'),/DETAILED_HISTORY_NOT_SUPPORTED/);
  assert.deepEqual(await adapter.lookup('ABC1234','provenance','order-test'),{
    auction:{status:'unavailable',source:'placadata'},
    accident:{status:'found',source:'placadata',details:{occurrenceCount:1}},
    theft:{status:'unavailable',source:'placadata'},
    restrictions:{status:'unavailable',source:'placadata'}
  });
});

test('Placadata recognizes the documented active lien and keeps other categories unavailable', async () => {
  const transport: typeof fetch = async () => Response.json({
    placa: 'ABC1234',
    restricoes: {
      pendencias: 1,
      itens: [
        { tipo: 'Alienação fiduciária', status: 'Ativa', syntheticPrivateField: 'discard' },
        { tipo: 'Alienação fiduciária', status: 'Baixada' },
        { tipo: 'Sinistro', status: 'Sem registro' }
      ],
    },
  });
  const adapter = new PlacadataHistory('test-only', 190, transport);
  assert.deepEqual(await adapter.lookup('ABC1234', 'provenance', 'order-test'), {
    auction: { status: 'unavailable', source: 'placadata' },
    accident: { status: 'unavailable', source: 'placadata' },
    theft: { status: 'unavailable', source: 'placadata' },
    restrictions: { status: 'found', source: 'placadata', details: { occurrenceCount: 1 } },
  });
});

test('CredPro stops polling when the lookup time budget is exhausted',async()=>{
  let elapsed = 0;
  const attempts: { method: string; startedAt: number }[] = [];
  const transport:typeof fetch = async (input,options) => {
    const method = options?.method ?? 'GET';
    attempts.push({method,startedAt:elapsed});
    elapsed += 9_000;
    if (String(input).endsWith('/itens')) return Response.json({itens:catalog});
    if (method === 'POST') return Response.json({pesquisa_id:42});
    return Response.json({status:'processando'});
  };
  const adapter = new CredProHistory(
    'test-only',{provenance:130,complete:130},transport,
    async (ms)=>{elapsed += ms;},
    ()=>elapsed
  );

  await assert.rejects(adapter.lookup('ABC1234','provenance','order-test'),/RESEARCH_PENDING_REVIEW/);
  assert.equal(attempts.filter(({method})=>method === 'POST').length,1);
  assert.equal(attempts.at(-1)?.startedAt,230_000);
  assert.equal(elapsed,239_000);
});

test('Placadata history always selects explicit groups, including the old commercial report', async () => {
  const requested: string[] = [];
  const transport: typeof fetch = async input => {
    const url = new URL(String(input));
    requested.push(url.searchParams.get('campos') ?? '');
    const identity = { placa: 'ABC1234', marca: 'Marca', modelo: 'Modelo LX', anoModelo: '2010' };
    return Response.json({
      placa: 'ABC1234', dadosPlaca: identity, fipe: identity,
      fichaCompleta: { titulo: 'Marca Modelo LX 2010', especificacoes: { potencia: '101 cv' } },
      restricoes: { itens: [{ tipo: 'Leilão' }] },
    });
  };
  const provider = new PlacadataHistory('offline-test-key', 100, transport, 190);
  await provider.lookup('ABC1234', 'provenance', 'offline-request');
  await provider.lookup('ABC1234', 'complete', 'offline-request');
  await provider.lookupCommercial('ABC1234', false);
  assert.deepEqual(requested, ['placa', 'placa,ficha', 'placa,ficha']);
});
