import {createHmac} from 'node:crypto';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {checkoutReleaseEnabled} from '../modules/catalog/application/checkout-release.ts';
import {classifyPaymentEvent} from '../modules/payments/domain/payment-event.ts';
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

test('gates commercial catalog and checkout on the same complete release configuration',()=>{
 const env={
  PAYMENTS_ENABLED:'true',CHECKOUT_RELEASE_READY:'true',HISTORY_LOOKUP_ENABLED:'true',
  REPORT_WORKER_ENABLED:'true',EMAIL_ENABLED:'true',MP_ACCESS_TOKEN:'fixture',
  MP_WEBHOOK_SECRET:'fixture',MP_COLLECTOR_ID:'7',APP_BASE_URL:'https://example.invalid',
 };
 assert.equal(checkoutReleaseEnabled(env),true);
 for(const key of Object.keys(env)){
  assert.equal(checkoutReleaseEnabled({...env,[key]:undefined}),false,key);
 }
 assert.equal(checkoutReleaseEnabled({...env,MP_ACCESS_TOKEN:'PLACEHOLDER_FIXTURE'}),false);
 assert.equal(checkoutReleaseEnabled({...env,APP_BASE_URL:'http://example.invalid'}),false);
});
