import { recordPlacadataBalanceFailure } from '../../shared/placadata-balance';
import { lockPlacadataBalance, remainingPlacadataBalance } from '../../shared/placadata-balance';
import { database } from '../../shared/db';
import { beginProviderRequest, finishProviderRequest, observeProviderRequest } from '../../shared/provider-request-ledger';
import { readVehicleIdentity, storeVehicleIdentity, vehicleIdentityExpired } from '../../vehicles/infrastructure/vehicle-data';
import { PlacadataInsufficientBalance } from '../../vehicles/infrastructure/placadata-billing';
import { requestDigest, subjectDigest } from '../../shared/request-guards';
import { posthogConfiguration, trackServerCommerceEvent } from '../../observability/posthog';
import { recordPreviewOutcome } from '../../observability/preview-events';
import { verifyPreviewTurnstile } from '../infrastructure/preview-verification';
import { vehiclePreviewConfiguration } from './preview-release';

export function vehiclePreviewEnabled() {
  return vehiclePreviewConfiguration() !== undefined;
}

type Configuration = NonNullable<ReturnType<typeof vehiclePreviewConfiguration>>;
type Vehicle = { make: string; model: string; year: number; modelYear?: number; manufactureYear?: number };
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

async function reservePreview(plate: string, plateHash: string, config: Configuration) {
  const db = await database().connect();
  try {
    await db.query('BEGIN');
    await db.query("SELECT pg_advisory_xact_lock(hashtextextended('vehicle-preview-v1-budget', 0))");
    const identity = config.cacheSeconds > 0
      ? await readVehicleIdentity(config.binding.code, plate, db, config.cacheSeconds) : undefined;
    if (identity) {
      await db.query('COMMIT');
      return {kind:'identity',identity} as const;
    }
    const { rows: [cached] } = await db.query<{status:Status}>(`
      SELECT status FROM vehicle_preview_reservations
      WHERE budget_scope='v1' AND provider_code=$1 AND plate_hash=$2 AND expires_at > clock_timestamp()
        AND (status IN ('reserved','unavailable')
          OR (status='not_found' AND $3::int > 0 AND reserved_at + ($3::int * interval '1 second') > clock_timestamp()))
      ORDER BY reserved_at DESC LIMIT 1
    `, [config.binding.code, plateHash, config.negativeCacheSeconds]);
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
        return {kind:'balance_limited',remaining} as const;
      }
    }
    const { rows: [reservation] } = await db.query<{id:string}>(`
      INSERT INTO vehicle_preview_reservations(plate_hash,cost_cents,provider_code,budget_scope,expires_at)
      VALUES($1,$2,$3,'v1',clock_timestamp()+interval '24 hours') RETURNING id
    `, [plateHash, config.binding.costCents, config.binding.code]);
    const provider = config.binding.code;
    const began = await beginProviderRequest(db, {
      operationId: reservation.id,
      provider, endpoint: 'vehicle_identity', groups: [provider === 'placadata' ? 'placa' : 'basico'],
      plan: 'free', environment: 'production', estimatedCostCents: config.binding.costCents,
    });
    if (!began) throw Error('PREVIEW_OPERATION_ALREADY_RESERVED');
    const expired = config.cacheSeconds > 0 && Boolean(posthogConfiguration()) &&
      await vehicleIdentityExpired(config.binding.code, plate, config.cacheSeconds, db);
    await db.query('COMMIT');
    return {kind:'reserved',id:reservation.id,expired} as const;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }
}

function publicVehicle({make, model, year, manufactureYear}: Vehicle): Vehicle {
  return {
    make, model, year, modelYear: year,
    ...(manufactureYear !== undefined ? { manufactureYear } : {}),
  };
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
    trackServerCommerceEvent('turnstile_validation_failed', {
      endpoint:'preview', reason: challenge === 'invalid' ? 'turnstile_invalid' : 'turnstile_unavailable',
    });
    await recordPreviewOutcome('turnstile_blocked');
    return {status:challenge === 'invalid' ? 'turnstile_invalid' : 'turnstile_unavailable'};
  }

  const plateHash = subjectDigest('vehicle-preview:' + config.binding.code + ':' + plate, config.requestSecret);
  const reservation = await reservePreview(plate, plateHash, config);
  const provider = config.binding.code === 'api_placas' ? 'apiplacas' : config.binding.code;
  const eventProperties = { provider, endpoint:'preview', environment:'production' };
  if (reservation.kind === 'balance_limited') {
    trackServerCommerceEvent('provider_balance_low', {
      ...eventProperties, reason:'insufficient_balance', balanceCents:Math.max(0,reservation.remaining),
    });
    await recordPreviewOutcome('budget_limited');
    return {status:'limited'};
  }
  if (reservation.kind === 'limited') {
    trackServerCommerceEvent('free_budget_exhausted', {...eventProperties,reason:'budget_exhausted'});
    await recordPreviewOutcome('budget_limited');
    return {status:'limited'};
  }
  if (reservation.kind === 'identity') {
    const { modelYear, ...identity } = reservation.identity;
    trackServerCommerceEvent('cache_hit',{...eventProperties,source:'local'});
    await recordPreviewOutcome('cache_identified');
    return {status:'identified', vehicle:{...identity,year:modelYear,modelYear}};
  }
  if (reservation.kind === 'cached') {
    if (reservation.cached.status === 'not_found') {
      trackServerCommerceEvent('cache_hit',{...eventProperties,source:'local',reason:'not_found'});
      await recordPreviewOutcome('cache_not_found');
      return {status:'not_found'};
    }
    await recordPreviewOutcome('cache_unavailable');
    return {status:'unavailable'};
  }

  const expense = {...eventProperties,source:'external',costCents:config.binding.costCents};
  trackServerCommerceEvent('cache_miss', {...expense}, reservation.id);
  if (reservation.expired) trackServerCommerceEvent('cache_expired', {...eventProperties,category:'identificacao'},reservation.id);
  observeProviderRequest(reservation.id, 'started');
  const start = performance.now();
  let result: PreviewResult;
  let insufficientBalance = false;
  try {
    const identity = await config.binding.provider.identify(plate);
    if (identity === null) {
      result = {status:'not_found'};
    } else {
      if (identity.plate !== plate) throw Error('PLATE_MISMATCH');
      const vehicle = publicVehicle(identity);
      try {
        const stored = await storeVehicleIdentity(
          { provider: config.binding.code, environment: 'production', fetchedAt: new Date() },
          { plate, make: vehicle.make, model: vehicle.model, modelYear: vehicle.modelYear ?? vehicle.year,
            manufactureYear: vehicle.manufactureYear },
        );
        if (stored) trackServerCommerceEvent('vehicle_data_refreshed', {
          ...eventProperties, source:'external', category:'identificacao',
        },reservation.id);
      } catch {
        // An optional cache write must not invalidate verified identification.
        console.error('VEHICLE_IDENTITY_CACHE_WRITE_FAILED');
      }
      result = {status:'identified',vehicle:{...vehicle,plate}};
    }
  } catch (error) {
    insufficientBalance = error instanceof PlacadataInsufficientBalance;
    if (insufficientBalance) await recordPlacadataBalanceFailure(error);
    result = {status:'unavailable'};
  }
  const durationMs = Math.round(performance.now() - start);
  const ttl = result.status === 'not_found' ? config.negativeCacheSeconds : result.status === 'unavailable' ? 86_400 : 0;
  const db = await database().connect();
  try {
    await db.query('BEGIN');
    await db.query(`
      UPDATE vehicle_preview_reservations SET status=$2,vehicle=NULL,
        plate_hash=CASE WHEN $3::int > 0 THEN plate_hash ELSE NULL END,
        expires_at=clock_timestamp()+($3::int * interval '1 second')
      WHERE id=$1 AND status='reserved'
    `, [reservation.id, result.status, ttl]);
    const outcome = insufficientBalance ? 'insufficient_balance' : result.status === 'identified' ? 'succeeded'
      : result.status === 'not_found' ? 'not_found' : 'uncertain';
    await finishProviderRequest(reservation.id, {
      outcome, chargeState: result.status === 'unavailable' ? 'uncertain' : 'estimated',
      ...(insufficientBalance ? { httpStatus: 402 } : {}),
      durationMs,
    }, db);
    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }
  observeProviderRequest(reservation.id, 'finished');
  await recordPreviewOutcome(result.status === 'identified' || result.status === 'not_found' ? result.status : 'provider_failed', durationMs);
  return result;
}
