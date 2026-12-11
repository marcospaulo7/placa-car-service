import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApiPlacas, apiPlacasPreviewBinding } from '../modules/consultations/infrastructure/api-placas.ts';

const data = {
  marca:'Montadora Sintética',
  modelo:'Modelo Sintético',
  ano:'2019',
  anoModelo:'2020',
  placa_modelo_antigo:'ABC1234',
  placa_modelo_novo:'ABC1C34',
  cor:' PRATA ',
  combustivel:'Flex',
  municipio:'São Leopoldo',
  uf:'rs',
  final_chassi:'OCULTAR',
  motor:'OCULTAR'
};
const basicResponse = {error:false,basico:{error:false,dados:data}};

test('API Placas uses only the basic v3 product and emits the model year and allowlisted fields',async()=>{
  let calls = 0;
  const fakeTransport:typeof fetch = async (url,init)=>{
    calls++;
    assert.equal(String(url),'https://wdapi2.com.br/v3/basico/ABC1C34');
    assert.equal(new Headers(init?.headers).get('Authorization'),'Bearer fixture-only');
    assert.equal(init?.redirect,'error');
    return Response.json(basicResponse);
  };
  const provider = new ApiPlacas('fixture-only',fakeTransport);
  assert.deepEqual(await provider.identify('abc1c34'),{
    plate:'ABC1C34',make:'Montadora Sintética',model:'Modelo Sintético',year:2020,
    identification:{color:'PRATA',fuel:'Flex',city:'São Leopoldo',state:'RS'}
  });
  assert.equal(calls,1);
  const oldPlate = new ApiPlacas('fixture-only',async()=>Response.json(basicResponse));
  assert.equal((await oldPlate.identify('ABC1234'))?.plate,'ABC1234');
});

test('API Placas requires the documented absence code and the same plate',async()=>{
  const failure = {error:true,codigo:'placa_nao_encontrada',placa:'ABC1234'};
  for (const payload of [failure,{...failure,codigo:'not_found'},{...failure,placa:'ZZZ9999'}]) {
    const provider = new ApiPlacas('fixture-only',async()=>Response.json(payload,{status:404}));
    if (payload === failure) assert.equal(await provider.identify('ABC1234'),null);
    else await assert.rejects(provider.identify('ABC1234'),/API_PLACAS_ERROR/);
  }
});

test('API Placas rejects errored blocks, unrelated plates and missing model years',async()=>{
  const trials = [
    [{...basicResponse,basico:{...basicResponse.basico,error:true}},/API_PLACAS_ERROR/],
    [{...basicResponse,basico:{error:false,dados:{...data,placa_modelo_antigo:'ZZZ9999'}}},/PLATE_MISMATCH/],
    [{...basicResponse,basico:{error:false,dados:{...data,anoModelo:undefined}}},/INVALID_API_PLACAS_SCHEMA/]
  ] as const;
  for (const [payload,error] of trials) {
    const provider = new ApiPlacas('fixture-only',async()=>Response.json(payload));
    await assert.rejects(provider.identify('ABC1234'),error);
  }
});

test('API Placas binding requires explicit commercial approval, a token and a positive configured quote',()=>{
  const env = {
    API_PLACAS_COMMERCIAL_APPROVED:'true',
    API_PLACAS_TOKEN:'fixture-only',
    API_PLACAS_LOOKUP_COST_CENTS:'8'
  };
  const binding = apiPlacasPreviewBinding(env);
  assert.equal(binding?.code,'apiplacas');
  assert.equal(binding?.costCents,8);
  assert.equal(apiPlacasPreviewBinding({...env,API_PLACAS_COMMERCIAL_APPROVED:'false'}),undefined);
  assert.equal(apiPlacasPreviewBinding({...env,API_PLACAS_TOKEN:'PLACEHOLDER_REPLACE_ME'}),undefined);
  assert.equal(apiPlacasPreviewBinding({...env,API_PLACAS_LOOKUP_COST_CENTS:'0'}),undefined);
});
