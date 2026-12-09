import test from 'node:test';
import assert from 'node:assert/strict';
import {createDemoFlow} from '../modules/demo/flow.mjs';
test('idempotency, payment validation, report expiration',()=>{
 let now=0;const f=createDemoFlow(()=>now);
 const c=f.consult('ABC1D23','key');assert.equal(f.consult('ABC1D23','key').id,c.id);
 assert.throws(()=>f.consult('ABC1D24','key'),/CONFLICT/);
 const o=f.order(c.id,'complete','demo@example.invalid');assert.equal(o.amount,2490);
 assert.throws(()=>f.confirm(o.id,1),/INVALID_PAYMENT/);
 const p=f.confirm(o.id,2490);assert.equal(p.notification.sent,false);assert.equal(f.report(p.token).simulated,true);
 assert.equal(f.confirm(o.id,2490).duplicate,true);now+=31*86400000;assert.equal(f.report(p.token),null);
});
test('rate limit',()=>{const f=createDemoFlow();for(let i=0;i<10;i++)f.consult('ABC1D23',String(i));assert.throws(()=>f.consult('ABC1D23','extra'),/RATE_LIMIT/);});
