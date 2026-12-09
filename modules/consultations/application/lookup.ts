import {claimConsultation} from '../infrastructure/idempotency';
import {reserveFreeLookup} from '../infrastructure/budget';
import {settleReservation} from '../infrastructure/budget-reconciliation';
import {allowRequest} from '../../shared/request-guards';
import {database} from '../../shared/db';
import {normalizePlate} from '../../vehicles/domain/plate';
import type {VehicleProvider} from '../domain/provider';
export async function lookup(input:{plate:string;key:string;subjectHash:string},provider:VehicleProvider,costCents:number){
 const plate=normalizePlate(input.plate);
 if(!await allowRequest('free',input.subjectHash,10))return {status:'limited'};
 // Scope key by trusted subject; never accept a subject hash directly from a public client.
 const {requestDigest}=await import('../../shared/request-guards');
 const claim=await claimConsultation(requestDigest(input.subjectHash+':'+input.key),plate);
 if(claim.kind!=='created')return claim;
 const id=claim.id;
 await database().query('UPDATE consultations SET owner_hash=$2 WHERE id=$1',[id,input.subjectHash]);
 if(!await reserveFreeLookup(id,costCents)){
 await database().query("UPDATE consultations SET status='failed' WHERE id=$1",[id]);return {status:'budget_exhausted'};
 }
 try{
 const vehicle=await provider.identify(plate);
 await settleReservation(id,'charged');
 await database().query("UPDATE consultations SET status='ready',result=$2 WHERE id=$1",[id,JSON.stringify({vehicle,simulated:false})]);
 return {status:'ready',id,vehicle};
 }catch{
 await settleReservation(id,'uncertain');
 await database().query("UPDATE consultations SET status='failed' WHERE id=$1",[id]);
 return {status:'failed'};
 }
}
