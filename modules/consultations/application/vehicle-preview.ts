import { database } from '../../shared/db';
import { allowRequest, subjectDigest } from '../../shared/request-guards';
import type { VehicleProvider } from '../domain/provider';
import { vehiclePreviewConfiguration } from './preview-release';

export function vehiclePreviewEnabled() {
  return vehiclePreviewConfiguration() !== undefined;
}

type Budget = NonNullable<ReturnType<typeof vehiclePreviewConfiguration>>;
type Vehicle = { make:string; model:string; year:number };
type Status = 'reserved' | 'identified' | 'not_found' | 'unavailable';
type PreviewResult = {status:'identified';vehicle:Vehicle & {plate:string}} |
  {status:'not_found' | 'unavailable' | 'limited'};

async function reservePreview(plateHash:string,budget:Budget) {
  const db = await database().connect();
  try {
    await db.query('BEGIN');
    await db.query("SELECT pg_advisory_xact_lock(hashtextextended('guest-provider-budget', 0))");
    await db.query(`
      UPDATE vehicle_preview_reservations SET plate_hash=NULL,vehicle=NULL
      WHERE plate_hash IS NOT NULL AND expires_at <= clock_timestamp()
    `);
    const { rows:[cached] } = await db.query<{status:Status;vehicle:Vehicle|null}>(`
      SELECT status,vehicle FROM vehicle_preview_reservations
      WHERE plate_hash=$1 AND expires_at > clock_timestamp()
      ORDER BY reserved_at DESC LIMIT 1
    `,[plateHash]);
    if (cached) {
      await db.query('COMMIT');
      return {kind:'cached',cached} as const;
    }

    const { rows:[usage] } = await db.query<{total:string;preview:string}>(`
      WITH preview AS (
        SELECT COALESCE(SUM(cost_cents),0) AS cents FROM vehicle_preview_reservations
        WHERE reserved_at >= date_trunc('day',now())
      ), orders_exposure AS (
        SELECT h.cost_cents FROM history_charge_reservations h
        JOIN jobs j ON j.id=h.job_id JOIN orders o ON o.id=j.order_id
        WHERE o.guest_access_hash IS NOT NULL AND h.reserved_at >= date_trunc('day',now())
        UNION ALL
        SELECT o.guest_provider_cost_cents FROM orders o
        WHERE o.guest_provider_cost_cents IS NOT NULL
          AND (o.status IN ('paid','processing')
            OR (o.status='pending' AND o.guest_checkout_expires_at > now()-interval '24 hours'))
          AND NOT EXISTS (SELECT 1 FROM jobs j JOIN history_charge_reservations h ON h.job_id=j.id
                          WHERE j.order_id=o.id AND j.kind='generate-report')
      )
      SELECT preview.cents AS preview,
             preview.cents + COALESCE((SELECT SUM(cost_cents) FROM orders_exposure),0) AS total
      FROM preview
    `);
    if (Number(usage.total) + budget.costCents > budget.combinedLimit ||
        Number(usage.preview) + budget.costCents > budget.previewLimit) {
      await db.query('COMMIT');
      return {kind:'limited'} as const;
    }

    const {rows:[reservation]} = await db.query<{id:string}>(`
      INSERT INTO vehicle_preview_reservations(plate_hash,cost_cents) VALUES($1,$2) RETURNING id
    `,[plateHash,budget.costCents]);
    await db.query('COMMIT');
    return {kind:'reserved',id:reservation.id} as const;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }
}

export async function previewVehicle(
  plate:string,sessionHash:string,provider:VehicleProvider,budget:Budget
):Promise<PreviewResult> {
  if (!await allowRequest('vehicle-preview-global','global',60) ||
      !await allowRequest('vehicle-preview',sessionHash,5)) return {status:'limited'};
  const plateHash = subjectDigest('vehicle-preview:placadata:' + plate,process.env.REQUEST_GUARD_SECRET ?? '');
  const reservation = await reservePreview(plateHash,budget);
  if (reservation.kind === 'limited') return {status:'limited'};
  if (reservation.kind === 'cached') {
    const {status,vehicle} = reservation.cached;
    if (status === 'identified' && vehicle) return {status,vehicle:{...vehicle,plate}};
    return {status:status === 'not_found' ? status : 'unavailable'};
  }

  let result:PreviewResult;
  let vehicle:Vehicle|null = null;
  try {
    const identity = await provider.identify(plate);
    if (identity === null) {
      result = {status:'not_found'};
    } else {
      const {plate:returnedPlate,make,model,year} = identity;
      if (returnedPlate !== plate) throw Error('PLATE_MISMATCH');
      vehicle = {make,model,year};
      result = {status:'identified',vehicle:{...vehicle,plate}};
    }
  } catch {
    result = {status:'unavailable'};
  }
  await database().query(`
    UPDATE vehicle_preview_reservations SET status=$2,vehicle=$3,
      expires_at=CASE WHEN $2='identified' THEN clock_timestamp()+interval '15 minutes'
                      WHEN $2='not_found' THEN clock_timestamp()+interval '1 hour'
                      ELSE expires_at END
    WHERE id=$1 AND status='reserved' AND plate_hash IS NOT NULL
  `,[reservation.id,result.status,vehicle]);
  return result;
}
