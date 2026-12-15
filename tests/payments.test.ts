import {createHmac} from 'node:crypto';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {checkoutHistoryQuotes} from '../modules/catalog/application/checkout-release.ts';
import {classifyPaymentEvent,classifyPaymentFailure} from '../modules/payments/domain/payment-event.ts';
import {MercadoPago} from '../modules/payments/infrastructure/mercado-pago.ts';

const payment={
 id:42,
 collector_id:7,
 status:'approved',
 currency_id:'BRL',
 external_reference:'a40ad790-f1b8-4d91-952f-b4f15b656d9d',
 transaction_amount:12.90,
};
const classify=(changes:Record<string,unknown>)=>classifyPaymentEvent({...payment,...changes},'42','7').kind;

test('classifies cumulative refunds independently of the detail string',()=>{
 assert.equal(classify({}),'approval');
 assert.equal(classify({transaction_amount_refunded:3}),'partial');
 assert.equal(classify({transaction_amount_refunded:12.90}),'reversal');
 assert.equal(classify({status:'charged_back'}),'reversal');
 assert.equal(classify({status:'pending'}),'ignored');
});

test('rejects untrusted payment identity and ambiguous or invalid amounts',()=>{
 for(const value of [
  {collector_id:8}, {id:43}, {currency_id:'USD'}, {external_reference:'invalid'},
  {transaction_amount:'12.90'}, {transaction_amount:0}, {transaction_amount_refunded:12.91},
  {transaction_amount_refunded:0.001}, {status_detail:'partially_refunded'},
 ]){
  assert.equal(classify(value),'invalid');
 }
});

test('checks timestamp units, signature freshness and duplicate signature fields offline',()=>{
 const secret='test-only-webhook-key';
 const client=new MercadoPago({accessToken:'',webhookSecret:secret,enabled:false,baseUrl:''});
 const now=1_800_000_000_000;
 for(const timestamp of ['1800000000','1800000000000']){
  const hash=createHmac('sha256',secret).update(`id:42;request-id:test;ts:${timestamp};`).digest('hex');
  const signature=`ts=${timestamp},v1=${hash}`;
  assert.equal(client.verify(signature,'test','42',now),true);
  assert.equal(client.verify(signature,'test','42',now+300_001),false);
  assert.equal(client.verify(signature,'test','43',now),false);
  assert.equal(client.verify(signature+`,ts=${timestamp}`,'test','42',now),false);
 }
});

const releaseEnvironment={
 MP_CHECKOUT_MODE:'sandbox',PAYMENTS_ENABLED:'true',CHECKOUT_RELEASE_READY:'true',HISTORY_LOOKUP_ENABLED:'true',
 REPORT_WORKER_ENABLED:'true',EMAIL_ENABLED:'true',MP_ACCESS_TOKEN:'fixture',
 MP_WEBHOOK_SECRET:'fixture',MP_COLLECTOR_ID:'7',APP_BASE_URL:'https://example.invalid',
 REQUEST_GUARD_SECRET:'r'.repeat(32),REPORT_DELIVERY_SECRET:'d'.repeat(32),WORKER_TRIGGER_SECRET:'w'.repeat(32),
 EMAIL_PROVIDER:'resend',RESEND_API_KEY:'fixture',EMAIL_FROM:'test@example.invalid',
 HISTORY_PROVIDER:'credpro',CREDPRO_API_KEY:'fixture',CREDPRO_PROVENANCE_MAX_CENTS:'100',
 CREDPRO_COMPLETE_MAX_CENTS:'200',HISTORY_MAX_COST_CENTS:'300',
};

test('requires configured payment, delivery, worker and history settings before selling',()=>{
 assert.deepEqual(checkoutHistoryQuotes(releaseEnvironment),{provenance:100});
 for(const key of Object.keys(releaseEnvironment)){
  assert.deepEqual(checkoutHistoryQuotes({...releaseEnvironment,[key]:undefined}),{},key);
 }
 for(const overrides of [
  {MP_ACCESS_TOKEN:'PLACEHOLDER_FIXTURE'},
  {MP_COLLECTOR_ID:'0'},
  {REPORT_DELIVERY_SECRET:'short'},
  {WORKER_TRIGGER_SECRET:'PLACEHOLDER_'.padEnd(32,'x')},
  {HISTORY_PROVIDER:'mock'},
  {CREDPRO_COMPLETE_MAX_CENTS:'NaN'},
  {EMAIL_PROVIDER:'mock'},
  {APP_BASE_URL:'https://example.invalid/path?x=1'},
 ]){
  assert.deepEqual(checkoutHistoryQuotes({...releaseEnvironment,...overrides}),{});
 }
});

test('disables individual plans based on provider support and cost',()=>{
 assert.deepEqual(checkoutHistoryQuotes({...releaseEnvironment,HISTORY_MAX_COST_CENTS:'150'}),{provenance:100});
 assert.deepEqual(checkoutHistoryQuotes({...releaseEnvironment,HISTORY_MAX_COST_CENTS:'99'}),{});
 assert.deepEqual(checkoutHistoryQuotes({
  ...releaseEnvironment,HISTORY_PROVIDER:'placadata',PLACADATA_API_KEY:'fixture',
  PLACADATA_HISTORY_COST_CENTS:'75',
 }),{provenance:75});
});

test('sends callbacks for the canonical app origin using an injected transport',async()=>{
 const order={id:payment.external_reference,priceCents:1290,title:'Fixture'};
 let captured:RequestInit|undefined;
 const transport:typeof fetch=async (url,options)=>{
  assert.equal(url,'https://api.mercadopago.com/checkout/preferences');
  captured=options;
  return Response.json({id:'fixture'});
 };
 const config={accessToken:'fixture',webhookSecret:'fixture',enabled:true,baseUrl:'https://example.invalid'};
 await new MercadoPago(config,transport).checkout(order);
 assert.equal(captured?.redirect,'error');
 const body=JSON.parse(String(captured?.body));
 assert.equal(body.notification_url,'https://example.invalid/api/webhooks/mercado-pago');
 assert.deepEqual(body.back_urls,{
  success:'https://example.invalid/checkout/result',
  pending:'https://example.invalid/checkout/result',
  failure:'https://example.invalid/checkout/result',
 });
 captured=undefined;
 for(const url of [
  'http://example.invalid','https://user@example.invalid','https://example.invalid/subpath',
  'https://example.invalid/?x=1','https://example.invalid/#fragment',
 ]){
  await assert.rejects(new MercadoPago({...config,baseUrl:url},transport).checkout(order));
 }
 assert.equal(captured,undefined);
});

test('authoritative payment lookup remains available with no checkout callback origin',async()=>{
 const transport:typeof fetch=async (url,options)=>{
  assert.equal(url,'https://api.mercadopago.com/v1/payments/42');
  assert.equal(options?.method,'GET');
  assert.equal(options?.redirect,'error');
  return Response.json(payment);
 };
 const client=new MercadoPago({accessToken:'fixture',webhookSecret:'fixture',enabled:true,baseUrl:''},transport);
 assert.deepEqual(await client.payment('42'),payment);
});

test('captures only provider-verified payment failure facts without changing reconciliation', () => {
 const rejected = {...payment, status:'rejected'};
 assert.equal(classifyPaymentEvent(rejected,'42','7').kind,'ignored');
 assert.deepEqual(classifyPaymentFailure(rejected,'42','7'),{
  orderId:payment.external_reference,total:1290,reason:'rejected',
 });
 assert.equal(classifyPaymentFailure(rejected,'43','7'),undefined);
 assert.equal(classifyPaymentFailure(rejected,'42','8'),undefined);
 assert.equal(classifyPaymentFailure({...rejected,external_reference:'invalid'},'42','7'),undefined);
 assert.equal(classifyPaymentFailure({...rejected,currency_id:'USD'},'42','7'),undefined);
 assert.equal(classifyPaymentFailure({...rejected,status:'pending'},'42','7'),undefined);
});
