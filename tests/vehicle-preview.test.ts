import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import { vehiclePreviewConfiguration } from '../modules/consultations/application/preview-release.ts';
import { validPreviewRequest, verifyPreviewTurnstile } from '../modules/consultations/infrastructure/preview-verification.ts';

const env = {
  VEHICLE_PREVIEW_ENABLED:'true', VEHICLE_PREVIEW_PROVIDER:'api_placas', REQUEST_GUARD_SECRET:'x'.repeat(32),
  VEHICLE_PREVIEW_BFF_SECRET:'y'.repeat(32),
  VEHICLE_PREVIEW_TURNSTILE_SECRET:'test-only-secret',
  VEHICLE_PREVIEW_TURNSTILE_SITE_KEY:'test-only-key',
  VEHICLE_PREVIEW_TURNSTILE_HOSTNAME:'placacar.example',
  API_PLACAS_KEY:'test-token', API_PLACAS_LOOKUP_COST_CENTS:'3',
  API_PLACAS_COMMERCIAL_APPROVED:'true',
  VEHICLE_PREVIEW_DAILY_LIMIT_CENTS:'300', VEHICLE_PREVIEW_MONTHLY_LIMIT_CENTS:'9000',
};

test('requires opt-in, approved provider, independent budgets and Turnstile config',()=>{
  const config = vehiclePreviewConfiguration(env);
  assert.equal(config?.binding.code,'api_placas');
  assert.equal(config?.binding.costCents,3);
  assert.equal(config?.cacheSeconds,0);
  assert.equal(config?.negativeCacheSeconds,0);
  assert.equal(config?.dailyCalls,100);
  assert.equal(config?.monthlyCalls,3000);
  assert.equal(vehiclePreviewConfiguration({...env,API_PLACAS_CACHE_APPROVED:'true'})?.cacheSeconds,900);
  for (const override of [
    {VEHICLE_PREVIEW_ENABLED:'false'},
    {API_PLACAS_COMMERCIAL_APPROVED:'false'},
    {API_PLACAS_LOOKUP_COST_CENTS:'0'},
    {VEHICLE_PREVIEW_DAILY_LIMIT_CENTS:''},
    {VEHICLE_PREVIEW_MONTHLY_LIMIT_CENTS:'2'},
    {VEHICLE_PREVIEW_IP_HOURLY_LIMIT:'0'},
    {VEHICLE_PREVIEW_TURNSTILE_SECRET:''},
    {VEHICLE_PREVIEW_TURNSTILE_HOSTNAME:'https://placacar.example'},
    {VEHICLE_PREVIEW_BFF_SECRET:'small'},
  ]) assert.equal(vehiclePreviewConfiguration({...env,...override}),undefined);
});

test('Placadata is exclusive default and requires a confirmed operational balance', () => {
  const placadata = {
    ...env, VEHICLE_PREVIEW_PROVIDER:undefined, VEHICLE_PREVIEW_DAILY_LIMIT_CENTS:undefined,
    PLACADATA_API_KEY:'fixture-only', PLACADATA_PREVIEW_COMMERCIAL_APPROVED:'true',
    PLACADATA_PLATE_LOOKUP_COST_CENTS:'10', PLACADATA_OPERATIONAL_BALANCE_CENTS:'500',
    PLACADATA_PAID_RESERVE_CENTS:'190', PLACADATA_BALANCE_AS_OF:'2020-01-01T00:00:00Z',
  };
  const config = vehiclePreviewConfiguration(placadata);
  assert.equal(config?.binding.code,'placadata');
  assert.equal(config?.binding.costCents,10);
  assert.equal(config?.dailyCents,500);
  assert.equal(config?.balance?.paidReserveCents,190);
  assert.equal(vehiclePreviewConfiguration({
    ...placadata, PLACADATA_TECHNICAL_REPORT_COST_CENTS: '120',
  })?.balance?.paidReserveCents, 240);
  assert.equal(vehiclePreviewConfiguration({
    ...placadata, PLACADATA_TECHNICAL_REPORT_COST_CENTS: '260',
  }), undefined);
  assert.equal(vehiclePreviewConfiguration({...placadata,API_PLACAS_CACHE_APPROVED:'true'})?.cacheSeconds,0);
  assert.equal(vehiclePreviewConfiguration({...placadata,PLACADATA_PREVIEW_CACHE_APPROVED:'true'})?.cacheSeconds,900);
  for (const override of [
    {PLACADATA_API_KEY:''},
    {PLACADATA_PREVIEW_COMMERCIAL_APPROVED:'false'},
    {PLACADATA_OPERATIONAL_BALANCE_CENTS:''},
    {PLACADATA_BALANCE_AS_OF:'invalid'},
    {PLACADATA_BALANCE_AS_OF:'2999-01-01T00:00:00Z'},
    {PLACADATA_PAID_RESERVE_CENTS:'501'},
    {VEHICLE_PREVIEW_PROVIDER:'unsupported'},
  ]) assert.equal(vehiclePreviewConfiguration({...placadata,...override}),undefined);
});

test('proxy signature binds plate, challenge, server session, source IP and fresh timestamp',()=>{
  const now = 1_800_000_000_000;
  const args = [String(now), 'S'.repeat(43), '192.0.2.5', 'ABC1D23', 'synthetic-token'] as const;
  const secret = 'x'.repeat(32);
  const signature = createHmac('sha256',secret).update(JSON.stringify(args)).digest('hex');
  assert.equal(validPreviewRequest(secret,signature,...args,now),true);
  assert.equal(validPreviewRequest(secret,signature,...args,now+60_001),false);
  assert.equal(validPreviewRequest(secret,signature,args[0],args[1],'192.0.2.6',args[3],args[4],now),false);
  assert.equal(validPreviewRequest(secret,signature,args[0],args[1],args[2],args[3],'other',now),false);
  assert.equal(validPreviewRequest(secret,'invalid',...args,now),false);
});

test('Siteverify requires success, matching action and hostname; replays and outages fail closed',async()=>{
  const valid = { success:true, hostname:'placacar.example', action:'vehicle_preview' };
  for (const [result, expected] of [
    [valid, 'verified'],
    [{...valid,hostname:'other.example'}, 'invalid'],
    [{...valid,action:'other'}, 'invalid'],
    [{success:false,'error-codes':['timeout-or-duplicate']}, 'invalid'],
    [{success:false,'error-codes':['internal-error']}, 'unavailable'],
    [{}, 'unavailable'],
  ] as const) {
    const transport: typeof fetch = async (url, init) => {
      assert.equal(url,'https://challenges.cloudflare.com/turnstile/v0/siteverify');
      assert.equal(init?.method,'POST');
      assert.equal((init?.body as URLSearchParams).get('remoteip'),'192.0.2.5');
      return Response.json(result);
    };
    assert.equal(await verifyPreviewTurnstile('test','placacar.example','token','192.0.2.5',transport),expected);
  }
  const outage: typeof fetch = async () => { throw Error('timeout'); };
  assert.equal(await verifyPreviewTurnstile('test','placacar.example','token','192.0.2.5',outage),'unavailable');
});
