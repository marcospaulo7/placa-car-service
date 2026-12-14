import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCredProSandbox} from '../modules/vehicles/infrastructure/credpro-sandbox.ts';

const settings = {
  CREDPRO_MODE:'sandbox',FEATURE_CREDPRO_SANDBOX_ENABLED:'true',
  FEATURE_CREDPRO_LIVE_ENABLED:'false',CREDPRO_SANDBOX_API_KEY:'cpk_test_fixture',
};

test('sandbox discovery fails closed with no explicit isolation or test key',()=>{
  for (const overrides of [{CREDPRO_MODE:'live'},{FEATURE_CREDPRO_LIVE_ENABLED:undefined},
    {CREDPRO_SANDBOX_API_KEY:'cpk_live_fixture'}]) {
    assert.throws(()=>createCredProSandbox({...settings,...overrides}),/DISABLED/);
  }
});

test('sandbox discovery never submits if the catalog is not explicitly sandbox',async()=>{
  const methods:string[] = [];
  const client = createCredProSandbox(settings,async (_url,init)=>{
    methods.push(init?.method??'');
    return Response.json({sandbox:false,itens:[]});
  });
  await assert.rejects(client.start('gravame','negative'),/UNCONFIRMED/);
  assert.deepEqual(methods,['GET']);
});

test('sandbox discovery uses a fixed fixture, resumes by research ID and emits allowlisted metadata',async()=>{
  const calls:string[] = [];
  const client = createCredProSandbox(settings,async (url,init)=>{
    calls.push(init?.method+':'+String(url));
    if (String(url).endsWith('/itens')) return Response.json({sandbox:true,itens:[
      {codigo:'gravame',preco:3,placa_obrigatoria:true,campos_extras:[]}
    ]});
    if (init?.method === 'POST') {
      assert.deepEqual(JSON.parse(String(init.body)),{placa:'ABC1D29',itens:['gravame']});
      return Response.json({sandbox:true,pesquisa_id:42,placa:'ABC1D29',status:'processando',valor_cobrado:0},{status:202});
    }
    return Response.json({sandbox:true,pesquisa_id:42,placa:'ABC1D29',itens:['gravame'],
      status:'concluido',valor_cobrado:0,resultados:[{item:'gravame',dados:{dados:{VEICULAR:{
        GRAVAME:{personal:'discard'},unverified:'discard'
      }}}}]});
  });
  const id = await client.start('gravame','positive');
  assert.deepEqual(await client.status(id,'gravame','positive'),{
    sandbox:true,status:'concluido',item:'gravame',returned:true,failed:false,
    blocks:['GRAVAME'],recallMessage:false,arrayData:false,
  });
  assert.deepEqual(calls,[
    'GET:https://cred-pro.com/v1/pesquisas/itens','POST:https://cred-pro.com/v1/pesquisas',
    'GET:https://cred-pro.com/v1/pesquisas/42'
  ]);
});
