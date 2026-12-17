import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {orderStatusAfterReversal} from '../modules/payments/domain/order-reversal.ts';

test('full reversal marks the order refunded only when no approved balance remains',()=>{
 assert.equal(orderStatusAfterReversal('ready',{count:0,full:0}),'refunded');
 assert.equal(orderStatusAfterReversal('failed',{count:1,full:0}),'failed');
 assert.equal(orderStatusAfterReversal('ready',{count:1,full:0}),'failed');
});

test('a reversal neither restores held orders nor replaces approved funding with ambiguous funding',()=>{
 assert.equal(orderStatusAfterReversal('failed',{count:1,full:1}),undefined);
 assert.equal(orderStatusAfterReversal('ready',{count:1,full:1}),undefined);
 assert.equal(orderStatusAfterReversal('ready',{count:2,full:1}),'failed');
 assert.equal(orderStatusAfterReversal('refunded',{count:1,full:0}),undefined);
});
