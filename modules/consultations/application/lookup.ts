import type {ListingProvider} from '../domain/listing-provider';
import {marketComparison} from './market';
import {claimConsultation} from '../infrastructure/idempotency';
import {reserveFreeLookup} from '../infrastructure/budget';
import {settleReservation} from '../infrastructure/budget-reconciliation';
import {allowRequest} from '../../shared/request-guards';
import {database} from '../../shared/db';
import {normalizePlate} from '../../vehicles/domain/plate';
import type {VehicleProvider} from '../domain/provider';
import {enrichMarket,type MarketBinding} from './enrich-market';
export async function lookup(input:{plate:string;key:string;subjectHash:string},provider:VehicleProvider,costCents:number,market?:{provider:ListingProvider;costCents:number}){
 const plate=normalizePlate(input.plate);
 if(!await allowRequest('free',input.subjectHash,10))return {status:'limited'};
 // Scope key by trusted subject; never accept a subject hash directly from a public client.
 const {requestDigest}=await import('../../shared/request-guards');
 const claim=await claimConsultation(requestDigest(input.subjectHash+':'+input.key),plate);
 if(claim.kind==='conflict')return {status:'conflict'};
 if(claim.kind==='existing'){
 const found=await database().query('SELECT status,result FROM consultations WHERE id=$1 AND owner_hash=$2',[claim.id,input.subjectHash]);
 const row=found.rows[0];return row?{status:row.status,id:claim.id,vehicle:row.result?.vehicle??null,market:row.result?.market??{status:'unavailable'}}:{status:'pending'};
 }
 const id=claim.id;
 await database().query('UPDATE consultations SET owner_hash=$2 WHERE id=$1',[id,input.subjectHash]);
 if(!await reserveFreeLookup(id,costCents+(market?.costCents??0))){
 await database().query("UPDATE consultations SET status='failed' WHERE id=$1",[id]);return {status:'budget_exhausted'};
 }
 try{
 const vehicle=await provider.identify(plate);
 if(!vehicle){await settleReservation(id,'charged');await database().query("UPDATE consultations SET status='failed' WHERE id=$1",[id]);return {status:'not_found'};}
 if(market){
 vehicle.market={status:'unavailable'};
 const latest=vehicle.fipe?.slice().sort((a,b)=>b.month.slice(3).localeCompare(a.month.slice(3))||b.month.slice(0,2).localeCompare(a.month.slice(0,2)))[0];
 if(vehicle.modelKey&&latest){try{vehicle.market=await marketComparison(market.provider,{modelKey:vehicle.modelKey,year:vehicle.year},latest.priceCents);}catch{/* reserve remains consumed conservatively */}}
 }
 await settleReservation(id,'charged');
 const market=await enrichMarket(id,vehicle,marketBinding).catch(()=>({status:'unavailable' as const}));
 await database().query("UPDATE consultations SET status='ready',result=$2 WHERE id=$1",[id,JSON.stringify({vehicle,market,simulated:false})]);
 return {status:'ready',id,vehicle,market};
 }catch{
 await settleReservation(id,'uncertain');
 await database().query("UPDATE consultations SET status='failed' WHERE id=$1",[id]);
 return {status:'failed'};
 }
}
