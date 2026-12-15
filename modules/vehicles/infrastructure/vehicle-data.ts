import type { PoolClient } from 'pg';
import { database } from '../../shared/db.ts';
import type { LedgerProvider } from '../../shared/provider-request-ledger.ts';
import { normalizePlate } from '../domain/plate.ts';
import { vehicleDataTtl, type ProvenanceCategory } from '../application/vehicle-data-policy.ts';

type Queryable = Pick<PoolClient, 'query'>;
type Source = { provider: LedgerProvider; environment: 'production' | 'sandbox'; fetchedAt: Date };
type Identity = { plate: string; make: string; model: string; modelYear: number; manufactureYear?: number };
type ExtendedIdentity = Identity & { trim?: string; color?: string; fuelType?: string; vehicleType?: string };
type ProvenanceStatus = 'found' | 'not_found' | 'unavailable' | 'not_covered' | 'temporary_error';

const validYear = (value: number) => Number.isInteger(value) && value >= 1886 && value <= 2200;
const bounded = (value: string | undefined, length: number) => value?.trim().slice(0, length) || null;
const exactCode = /^[0-9]{6}-[0-9]$/;
const modelKey = /^[a-zA-Z0-9_.:-]{1,128}$/;

function sourceTtl(source: Source, category: Parameters<typeof vehicleDataTtl>[1]) {
  if (source.environment !== 'production' || !Number.isFinite(source.fetchedAt.getTime())) return;
  return vehicleDataTtl(source.provider, category, 'persist');
}

export async function readVehicleIdentity(
  provider: LedgerProvider, plate: string, db?: Queryable, maximumAgeSeconds?: number,
): Promise<Identity | undefined> {
  const ttl = vehicleDataTtl(provider, 'identity', 'reuse');
  if (!ttl) return;
  const { rows: [row] } = await (db ?? database()).query<Identity & { manufactureYear: number | null }>(
    `SELECT plate,make,model,model_year AS "modelYear",manufacture_year AS "manufactureYear"
     FROM vehicles WHERE plate=$1 AND source_provider=$2 AND expires_at>clock_timestamp() AND mapping_version=1
     AND fetched_at + ($3::int * interval '1 second') > clock_timestamp()`,
    [normalizePlate(plate), provider, Math.min(ttl, maximumAgeSeconds ?? ttl)],
  );
  if (row) return {
    plate: row.plate, make: row.make, model: row.model, modelYear: row.modelYear,
    ...(row.manufactureYear !== null ? { manufactureYear: row.manufactureYear } : {}),
  };
}

export async function vehicleIdentityExpired(provider: LedgerProvider, plate: string, maximumAgeSeconds: number, db: Queryable) {
  const ttl = vehicleDataTtl(provider, 'identity', 'reuse');
  if (!ttl) return false;
  const result = await db.query(
    `SELECT 1 FROM vehicles WHERE plate=$1 AND source_provider=$2
     AND (expires_at<=clock_timestamp() OR fetched_at + ($3::int * interval '1 second')<=clock_timestamp())`,
    [normalizePlate(plate), provider, Math.min(ttl, maximumAgeSeconds)],
  );
  return result.rowCount === 1;
}

export async function storeVehicleIdentity(source: Source, identity: ExtendedIdentity, db?: Queryable) {
  const ttl = sourceTtl(source, 'identity');
  const make = bounded(identity.make, 120);
  const model = bounded(identity.model, 160);
  if (!ttl || !make || !model || !validYear(identity.modelYear)) return false;
  const result = await (db ?? database()).query(
    `INSERT INTO vehicles(plate,source_provider,make,model,trim,manufacture_year,model_year,color,fuel_type,
      vehicle_type,fetched_at,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11::timestamptz+($12::int*interval '1 second'))
     ON CONFLICT(plate,source_provider) DO UPDATE SET make=EXCLUDED.make,model=EXCLUDED.model,trim=EXCLUDED.trim,
       manufacture_year=EXCLUDED.manufacture_year,model_year=EXCLUDED.model_year,color=EXCLUDED.color,
       fuel_type=EXCLUDED.fuel_type,vehicle_type=EXCLUDED.vehicle_type,fetched_at=EXCLUDED.fetched_at,
       expires_at=EXCLUDED.expires_at,updated_at=clock_timestamp(),mapping_version=EXCLUDED.mapping_version
     WHERE vehicles.fetched_at <= EXCLUDED.fetched_at`,
    [normalizePlate(identity.plate), source.provider, make, model, bounded(identity.trim, 160),
      identity.manufactureYear !== undefined && validYear(identity.manufactureYear) ? identity.manufactureYear : null,
      identity.modelYear, bounded(identity.color, 80), bounded(identity.fuelType, 80), bounded(identity.vehicleType, 80), source.fetchedAt, ttl],
  );
  return result.rowCount === 1;
}

type TechnicalData = {
  power?: string; displacement?: string; engine?: string; transmission?: string; consumption?: string;
  safetyRating?: string; modelRating?: string; equipment?: readonly string[]; commonProblems?: readonly string[];
};
type Catalog = {
  exactModelKey: string; make: string; model: string; trim: string; modelYear: number; fipeCode?: string;
  technical: TechnicalData;
};

export async function storeVehicleCatalog(source: Source, record: Catalog, db?: Queryable) {
  const ttl = sourceTtl(source, 'catalog');
  const make = bounded(record.make, 120);
  const model = bounded(record.model, 160);
  const trim = bounded(record.trim, 160);
  if (!ttl || !make || !model || !trim || !validYear(record.modelYear) || !modelKey.test(record.exactModelKey)) return;
  const { power, displacement, engine, transmission, consumption, safetyRating, modelRating, equipment, commonProblems } = record.technical;
  const technical = {
    power: bounded(power, 80), displacement: bounded(displacement, 80), engine: bounded(engine, 80),
    transmission: bounded(transmission, 80), consumption: bounded(consumption, 80),
    safetyRating: bounded(safetyRating, 80), modelRating: bounded(modelRating, 80),
    equipment: equipment?.slice(0, 60).map(value => bounded(value, 120)).filter(Boolean),
    commonProblems: commonProblems?.slice(0, 12).map(value => bounded(value, 120)).filter(Boolean),
  };
  await (db ?? database()).query(
    `INSERT INTO vehicle_catalog(source_provider,exact_model_key,make,model,trim,model_year,fipe_code,technical,fetched_at,expires_at)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$9::timestamptz+($10::int*interval '1 second'))
     ON CONFLICT(source_provider,exact_model_key) DO UPDATE SET make=EXCLUDED.make,model=EXCLUDED.model,trim=EXCLUDED.trim,
       model_year=EXCLUDED.model_year,fipe_code=EXCLUDED.fipe_code,technical=EXCLUDED.technical,
       fetched_at=EXCLUDED.fetched_at,expires_at=EXCLUDED.expires_at,updated_at=clock_timestamp(),mapping_version=EXCLUDED.mapping_version
     WHERE vehicle_catalog.fetched_at <= EXCLUDED.fetched_at`,
    [source.provider, record.exactModelKey, make, model, trim, record.modelYear,
      exactCode.test(record.fipeCode ?? '') ? record.fipeCode : null, technical, source.fetchedAt, ttl],
  );
}

export async function readVehicleCatalog(provider: LedgerProvider, exactModelKey: string, db?: Queryable) {
  const ttl = vehicleDataTtl(provider, 'catalog', 'reuse');
  if (!ttl || !modelKey.test(exactModelKey)) return;
  const { rows: [row] } = await (db ?? database()).query<Catalog>(
    `SELECT exact_model_key AS "exactModelKey",make,model,trim,model_year AS "modelYear",fipe_code AS "fipeCode",technical
     FROM vehicle_catalog WHERE source_provider=$1 AND exact_model_key=$2 AND expires_at>clock_timestamp() AND mapping_version=1
     AND fetched_at + ($3::int * interval '1 second') > clock_timestamp()`,
    [provider, exactModelKey, ttl],
  );
  return row;
}

type Provenance = {
  plate: string; category: ProvenanceCategory; status: ProvenanceStatus; externalSearchId?: string; occurrenceCount?: number;
};

export async function storeVehicleProvenance(source: Source, evidence: Provenance, db?: Queryable) {
  const ttl = sourceTtl(source, evidence.category);
  if (!ttl || source.provider === 'api_placas') return;
  await (db ?? database()).query(
    `INSERT INTO vehicle_provenance(plate,source_provider,category,status,external_search_id,occurrence_count,fetched_at,expires_at)
     VALUES($1,$2,$3,$4,$5,$6,$7,$7::timestamptz+($8::int*interval '1 second'))
     ON CONFLICT(plate,source_provider,category) DO UPDATE SET status=EXCLUDED.status,external_search_id=EXCLUDED.external_search_id,
       occurrence_count=EXCLUDED.occurrence_count,fetched_at=EXCLUDED.fetched_at,expires_at=EXCLUDED.expires_at,updated_at=clock_timestamp(),mapping_version=EXCLUDED.mapping_version
     WHERE vehicle_provenance.fetched_at <= EXCLUDED.fetched_at`,
    [normalizePlate(evidence.plate), source.provider, evidence.category, evidence.status, evidence.externalSearchId ?? null,
      evidence.occurrenceCount ?? null, source.fetchedAt, ttl],
  );
}

export async function readVehicleProvenance(
  provider: LedgerProvider, plate: string, category: ProvenanceCategory, db?: Queryable,
) {
  const ttl = vehicleDataTtl(provider, category, 'reuse');
  if (!ttl || provider === 'api_placas') return;
  const { rows: [row] } = await (db ?? database()).query<Pick<Provenance, 'category' | 'status' | 'occurrenceCount'>>(
    `SELECT category,status,occurrence_count AS "occurrenceCount" FROM vehicle_provenance
     WHERE source_provider=$1 AND plate=$2 AND category=$3 AND expires_at>clock_timestamp() AND mapping_version=1
     AND fetched_at + ($4::int * interval '1 second') > clock_timestamp()`,
    [provider, normalizePlate(plate), category, ttl],
  );
  return row;
}

type Fipe = {
  code: string; competence: string; priceCents: number; changeBasisPoints?: number; matchQuality: 'exact' | 'family';
};

export async function storeVehicleFipe(source: Source, record: Fipe, db?: Queryable) {
  const ttl = sourceTtl(source, 'fipe');
  if (!ttl || !exactCode.test(record.code) || !/^\d{4}-(0[1-9]|1[0-2])-01$/.test(record.competence)) return;
  await (db ?? database()).query(
    `INSERT INTO vehicle_fipe_history(source_provider,fipe_code,competence,price_cents,change_basis_points,
       match_quality,fetched_at,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,
       LEAST($7::timestamptz+($8::int*interval '1 second'),
         (date_trunc('month',$7::timestamptz AT TIME ZONE 'UTC')+interval '1 month') AT TIME ZONE 'UTC'))
     ON CONFLICT(source_provider,fipe_code,competence) DO UPDATE SET price_cents=EXCLUDED.price_cents,
       change_basis_points=EXCLUDED.change_basis_points,match_quality=EXCLUDED.match_quality,
       fetched_at=EXCLUDED.fetched_at,expires_at=EXCLUDED.expires_at,updated_at=clock_timestamp(),mapping_version=EXCLUDED.mapping_version
     WHERE vehicle_fipe_history.fetched_at <= EXCLUDED.fetched_at
       AND (vehicle_fipe_history.match_quality <> 'exact' OR EXCLUDED.match_quality='exact'
         OR vehicle_fipe_history.expires_at <= clock_timestamp())`,
    [source.provider, record.code, record.competence, record.priceCents, record.changeBasisPoints ?? null,
      record.matchQuality, source.fetchedAt, ttl],
  );
}

export async function readExactVehicleFipe(provider: LedgerProvider, code: string, db?: Queryable) {
  const ttl = vehicleDataTtl(provider, 'fipe', 'reuse');
  if (!ttl || !exactCode.test(code)) return [];
  const { rows } = await (db ?? database()).query<Omit<Fipe, 'code' | 'matchQuality'>>(
    `SELECT to_char(competence,'YYYY-MM-DD') AS competence,price_cents AS "priceCents",change_basis_points AS "changeBasisPoints"
     FROM vehicle_fipe_history WHERE source_provider=$1 AND fipe_code=$2 AND match_quality='exact' AND mapping_version=1
     AND fetched_at >= date_trunc('month',clock_timestamp(),'UTC')
     AND expires_at>clock_timestamp() AND fetched_at + ($3::int * interval '1 second') > clock_timestamp()
     ORDER BY competence DESC LIMIT 120`,
    [provider, code, ttl],
  );
  return rows;
}

export async function purgeExpiredVehicleData() {
  const db = database();
  for (const table of ['vehicles', 'vehicle_catalog', 'vehicle_provenance', 'vehicle_fipe_history']) {
    await db.query(
      `DELETE FROM ${table} WHERE id IN (
         SELECT id FROM ${table} WHERE expires_at <= clock_timestamp()
         ORDER BY expires_at LIMIT 100 FOR UPDATE SKIP LOCKED
       )`,
    );
  }
}
