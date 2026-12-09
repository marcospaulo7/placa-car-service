import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizePlate} from '../modules/vehicles/domain/plate.ts';
import {compareListings,type Listing} from '../modules/consultations/domain/market-comparison.ts';
test('normalizes legacy and Mercosur plates',()=>{
 assert.equal(normalizePlate(' abc-1234 '),'ABC1234');
 assert.equal(normalizePlate('abc1d23'),'ABC1D23');
 for(const value of ['ABC','1234567','ABC1DD3','ABC12345','ABC/1234'])assert.throws(()=>normalizePlate(value));
});
const listing=(id:string,priceCents:number,modelKey='a|b|c',year=2020):Listing=>({id,priceCents,modelKey,year});
test('market median excludes duplicates and non-comparable cars',()=>{
 const result=compareListings([listing('1',100),listing('2',200),listing('3',300),listing('4',400),listing('5',500),listing('5',500),listing('6',1,'other'),listing('7',1,'a|b|c',2021),listing('8',-1)],'a|b|c',2020,250);
 assert.equal(result.status,'available');
 if(result.status==='available'){assert.equal(result.sampleSize,5);assert.equal(result.medianCents,300);assert.ok(Math.abs(result.differencePercent-20)<0.00001);}
});
test('market fails closed with insufficient evidence or invalid FIPE',()=>{
 const data=Array.from({length:5},(_,i)=>listing(String(i),100+i));
 assert.equal(compareListings(data.slice(0,4),'a|b|c',2020,100).status,'unavailable');
 assert.equal(compareListings(data,'a|b|c',2020,0).status,'unavailable');
});
