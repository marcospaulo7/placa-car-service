import { recordPlacadataBalanceFailure } from '../../shared/placadata-balance';
import { lockPlacadataBalance, remainingPlacadataBalance } from '../../shared/placadata-balance';
import { database } from '../../shared/db';
import { requestDigest, subjectDigest } from '../../shared/request-guards';
import { recordPreviewOutcome } from '../../observability/preview-events';
import { verifyPreviewTurnstile } from '../infrastructure/preview-verification';
import { vehiclePreviewConfiguration } from './preview-release';

export function vehiclePreviewEnabled() {
  return vehiclePreviewConfiguration() !== undefined;
}

type Configuration = NonNullable<ReturnType<typeof vehiclePreviewConfiguration>>;
type Vehicle = { make: string; model: string; year: number };
type Status = 'reserved' | 'identified' | 'not_found' | 'unavailable';
type PreviewResult = {status:'identified'; vehicle:Vehicle & {plate:string}} |
  {status:'not_found' | 'unavailable' | 'limited' | 'turnstile_invalid' | 'turnstile_unavailable'};

async function allowPreviewRequest(session: string, ip: string, config: Configuration) {
  const db = await database().connect();
  try {
    await db.query('BEGIN');
    const result = await db.query(
      `INSERT INTO request_rate_windows(scope,subject_hash,window_start,hits) VALUES
          ('vehicle-preview-browser',$1,date_trunc('hour',now()),1),
          ('vehicle-preview-ip',$2,date_trunc('hour',now()),1),
          ('vehicle-preview-global','global',date_trunc('minute',now()),1)
        ON CONFLICT(scope,subject_hash,window_start) DO UPDATE
          SET hits=request_rate_windows.hits+1
          WHERE request_rate_windows.hits < CASE excluded.scope
            WHEN 'vehicle-preview-browser' THEN $3::int WHEN 'vehicle-preview-ip' THEN $4::int ELSE $5::int END
        RETURNING scope`,
      [subjectDigest(session, config.requestSecret), subjectDigest(ip, config.requestSecret),
        config.browserLimit, config.ipLimit, config.globalLimit],
    );
    if (result.rowCount !== 3) {
      await db.query('ROLLBACK');
      return false;
    }
    await db.query('COMMIT');
    return true;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }
}

async function reservePreview(plateHash: string, config: Configuration) {
  const db = await database().connect();
  try {
    await db.query('BEGIN');
    await db.query("SELECT pg_advisory_xact_lock(hashtextextended('vehicle-preview-v1-budget', 0))");
    const { rows: [cached] } = await db.query<{status:Status;vehicle:Vehicle|null}>(`
      SELECT status,vehicle FROM vehicle_preview_reservations
      WHERE budget_scope='v1' AND provider_code=$1 AND plate_hash=$2 AND expires_at > clock_timestamp()
        AND (status IN ('reserved','unavailable')
          OR (status='identified' AND $3::int > 0 AND reserved_at + ($3::int * interval '1 second') > clock_timestamp())
          OR (status='not_found' AND $4::int > 0 AND reserved_at + ($4::int * interval '1 second') > clock_timestamp()))
      ORDER BY reserved_at DESC LIMIT 1
    `, [config.binding.code, plateHash, config.cacheSeconds, config.negativeCacheSeconds]);
    if (cached) {
      await db.query('COMMIT');
      return {kind:'cached',cached} as const;
    }

    // UTC billing boundaries and server-side lock make all callers share the same limits.
    const { rows: [usage] } = await db.query<{daily_cents:string; monthly_cents:string; daily_calls:string; monthly_calls:string}>(`
      WITH boundaries AS (
        SELECT date_trunc('day',clock_timestamp(),'UTC') AS day,
               date_trunc('month',clock_timestamp(),'UTC') AS month
      )
      SELECT COALESCE(SUM(cost_cents) FILTER (WHERE reserved_at >= boundaries.day),0) AS daily_cents,
             COALESCE(SUM(cost_cents),0) AS monthly_cents,
             COUNT(*) FILTER (WHERE reserved_at >= boundaries.day) AS daily_calls,
             COUNT(*) AS monthly_calls
      FROM vehicle_preview_reservations, boundaries
      WHERE budget_scope='v1' AND reserved_at >= boundaries.month
    `);
    if (Number(usage.daily_cents) + config.binding.costCents > config.dailyCents ||
        Number(usage.monthly_cents) + config.binding.costCents > config.monthlyCents ||
        Number(usage.daily_calls) >= config.dailyCalls || Number(usage.monthly_calls) >= config.monthlyCalls) {
      await db.query('COMMIT');
      return {kind:'limited'} as const;
    }
    if (config.binding.code === 'placadata' && config.balance) {
      await lockPlacadataBalance(db);
      const remaining = await remainingPlacadataBalance(db, config.balance);
      if (remaining < config.balance.paidReserveCents + config.binding.costCents) {
        await db.query('COMMIT');
        return {kind:'limited'} as const;
      }
    }
    const { rows: [reservation] } = await db.query<{id:string}>(`
      INSERT INTO vehicle_preview_reservations(plate_hash,cost_cents,provider_code,budget_scope,expires_at)
      VALUES($1,$2,$3,'v1',clock_timestamp()+interval '30 seconds') RETURNING id
    `, [plateHash, config.binding.costCents, config.binding.code]);
    await db.query('COMMIT');
    return {kind:'reserved',id:reservation.id} as const;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }
}

function publicVehicle({make, model, year}: Vehicle): Vehicle {
  return {make, model, year};
}

export async function previewVehicle(
  plate: string, session: string, ip: string, token: string, config: Configuration,
): Promise<PreviewResult> {
  if (!await allowPreviewRequest(session, ip, config)) {
    await recordPreviewOutcome('rate_limited');
    return {status:'limited'};
  }
  // Reserve a token locally before Siteverify so even simultaneous replays are single-use.
  const used = await database().query(
    `INSERT INTO vehicle_preview_turnstile_tokens(token_hash) VALUES($1) ON CONFLICT DO NOTHING`,
    [requestDigest(token)],
  );
  const challenge = used.rowCount === 1
    ? await verifyPreviewTurnstile(config.turnstileSecret, config.turnstileHostname, token, ip)
    : 'invalid';
  if (challenge !== 'verified') {
    await recordPreviewOutcome('turnstile_blocked');
    return {status:challenge === 'invalid' ? 'turnstile_invalid' : 'turnstile_unavailable'};
  }

  const plateHash = subjectDigest('vehicle-preview:' + config.binding.code + ':' + plate, config.requestSecret);
  const reservation = await reservePreview(plateHash, config);
  if (reservation.kind === 'limited') {
    await recordPreviewOutcome('budget_limited');
    return {status:'limited'};
  }
  if (reservation.kind === 'cached') {
    const { status, vehicle } = reservation.cached;
    if (status === 'identified' && vehicle) {
      await recordPreviewOutcome('cache_identified');
      return {status, vehicle:{...publicVehicle(vehicle),plate}};
    }
    if (status === 'not_found') {
      await recordPreviewOutcome('cache_not_found');
      return {status};
    }
    await recordPreviewOutcome('cache_unavailable');
    return {status:'unavailable'};
  }

  const start = performance.now();
  let result: PreviewResult;
  let vehicle: Vehicle | null = null;
  try {
    const identity = await config.binding.provider.identify(plate);
    if (identity === null) {
      result = {status:'not_found'};
    } else {
      if (identity.plate !== plate) throw Error('PLATE_MISMATCH');
      vehicle = publicVehicle(identity);
      result = {status:'identified',vehicle:{...vehicle,plate}};
    }
  } catch (error) {
    await recordPlacadataBalanceFailure(error);
    result = {status:'unavailable'};
  }
  const durationMs = Math.round(performance.now() - start);
  const ttl = result.status === 'identified' ? config.cacheSeconds
    : result.status === 'not_found' ? config.negativeCacheSeconds : 30;
  // Retain the financial reservation for every attempted lookup. Cache only the licensed DTO.
  await database().query(`
    UPDATE vehicle_preview_reservations SET status=$2,vehicle=$3,
      plate_hash=CASE WHEN $4::int > 0 THEN plate_hash ELSE NULL END,
      expires_at=clock_timestamp()+($4::int * interval '1 second')
    WHERE id=$1 AND status='reserved'
  `, [reservation.id, result.status, ttl > 0 ? vehicle : null, ttl]);
  await recordPreviewOutcome(result.status === 'identified' || result.status === 'not_found' ? result.status : 'provider_failed', durationMs);
  return result;
}
