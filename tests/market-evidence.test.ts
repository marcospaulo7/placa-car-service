import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compareListings,latestFipePrice} from '../modules/consultations/domain/market-comparison.ts';

test('market excludes an ID whose prices conflict, regardless of result order',()=>{
  const listings = Array.from({length:5},(_,index)=>({
    id:String(index),priceCents:100+index,modelKey:'a|b|c',year:2020
  }));
  const conflicting = {...listings[0],priceCents:200};
  const blankId = {...listings[0],id:''};
  for (const items of [[...listings,conflicting,blankId],[conflicting,blankId,...listings]]) {
    assert.deepEqual(compareListings(items,'a|b|c',2020,100),{status:'unavailable'});
  }
});

test('latest FIPE uses calendar order and requires an unambiguous reference price',()=>{
  const latest = {month:'01/2026',priceCents:210};
  const history = [latest,{month:'12/2025',priceCents:200},latest,{month:'13/2027',priceCents:500}];
  assert.equal(latestFipePrice(history),210);
  assert.equal(latestFipePrice([...history,{...latest,priceCents:211}]),undefined);
  assert.equal(latestFipePrice([{...latest,priceCents:0},...history]),undefined);
});
