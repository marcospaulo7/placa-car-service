import { recordPlacadataBalanceFailure } from '../../shared/placadata-balance';
import {claimConsultation} from '../infrastructure/idempotency';
import {reserveFreeLookup} from '../infrastructure/budget';
import {settleReservation} from '../infrastructure/budget-reconciliation';
import {allowRequest,requestDigest} from '../../shared/request-guards';
import {database} from '../../shared/db';
import {normalizePlate} from '../../vehicles/domain/plate';
import type {VehicleIdentity,VehicleProvider} from '../domain/provider';
import {enrichMarket,type MarketBinding} from './enrich-market';

type FailureStatus = 'failed' | 'not_found' | 'budget_exhausted';
const unavailableMarket = {status:'unavailable' as const};

async function failLookup(id:string,status:FailureStatus) {
  await database().query(
    "UPDATE consultations SET status='failed',result=$2 WHERE id=$1 AND status='pending'",
    [id, JSON.stringify({outcome: status})]
  );
  return {status};
}

export async function lookup(
  input:{plate:string;key:string;subjectHash:string;providerCode?:string},
  provider:VehicleProvider,
  costCents:number,
  marketBinding?:MarketBinding
) {
  const plate = normalizePlate(input.plate);
  if (!await allowRequest('free',input.subjectHash,10)) return {status:'limited'};

  // Scope keys to the trusted session owner before claiming the consultation.
  const scopedKey = requestDigest(input.subjectHash+':'+input.key);
  const claim = await claimConsultation(scopedKey,plate,input.subjectHash);
  if (claim.kind === 'conflict') return {status:'conflict'};

  const id = claim.id;
  if (claim.kind === 'existing') {
    const found = await database().query(
      'SELECT status,result FROM consultations WHERE id=$1 AND owner_hash=$2',
      [id,input.subjectHash]
    );
    const row = found.rows[0];
    if (row?.status === 'ready') {
      return {status:'ready',id,vehicle:row.result?.vehicle??null,market:row.result?.market??unavailableMarket};
    }
    if (row?.status === 'pending') return {status:'pending'};
    const outcome = row?.result?.outcome;
    return {status:outcome === 'not_found' || outcome === 'budget_exhausted' ? outcome : 'failed'};
  }

  if (!await reserveFreeLookup(id,costCents,input.providerCode)) return failLookup(id,'budget_exhausted');

  let vehicle:VehicleIdentity|null;
  try {
    vehicle = await provider.identify(plate);
  } catch (error) {
    await recordPlacadataBalanceFailure(error);
    // The provider may have charged even when its response could not be consumed.
    await settleReservation(id,'uncertain');
    return failLookup(id,'failed');
  }

  await settleReservation(id,'charged');
  if (!vehicle) return failLookup(id,'not_found');

  const market = await enrichMarket(id,vehicle,marketBinding).catch(()=>unavailableMarket);
  await database().query(
    "UPDATE consultations SET status='ready',result=$2 WHERE id=$1 AND status='pending'",
    [id,JSON.stringify({vehicle,market,simulated:false,vehicleSource:input.providerCode})]
  );
  return {status:'ready',id,vehicle,market};
}
