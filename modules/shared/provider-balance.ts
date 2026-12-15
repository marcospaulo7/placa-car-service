import type { PoolClient } from 'pg';
import type { LedgerProvider } from './provider-request-ledger.ts';

export type BalanceSnapshot = { cents: number; observedAt: string };

export async function lockProviderBalance(db: PoolClient, provider: LedgerProvider) {
  const scope = provider === 'placadata' ? 'guest-provider-budget' : 'provider-balance:' + provider;
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [scope]);
}

// When used to admit work, hold the provider lock until the reservation commits.
export async function providerAvailableBalance(db: PoolClient, provider: LedgerProvider, fallback?: BalanceSnapshot) {
  const { rows: [row] } = await db.query<{
    asOf: string; declaredCents: number; movementsCents: string; accountedCents: string; reservedCents: string;
  }>(`
    WITH anchors AS (
      SELECT id,effective_at,amount_cents FROM provider_balance_movements
      WHERE provider=$1 AND kind IN ('opening_balance','reconciliation') AND effective_at<=statement_timestamp()
      UNION ALL
      SELECT 0::bigint,$2::timestamptz,$3::integer WHERE $2 IS NOT NULL AND $3 IS NOT NULL
    ), anchor AS (
      SELECT id,effective_at,amount_cents FROM anchors ORDER BY effective_at DESC,id DESC LIMIT 1
    )
    SELECT to_char(a.effective_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "asOf",
      a.amount_cents AS "declaredCents",
      COALESCE((SELECT SUM(m.amount_cents) FROM provider_balance_movements m WHERE m.provider=$1
        AND m.kind IN ('credit','adjustment','refund') AND m.effective_at<=statement_timestamp()
        AND (m.effective_at,m.id)>(a.effective_at,a.id)),0) AS "movementsCents",
      COALESCE((SELECT SUM(r.accounted_cost_cents) FROM provider_requests r
        WHERE r.provider=$1 AND r.environment='production'
          AND (r.started_at>=a.effective_at OR COALESCE(r.financial_effective_at,r.finished_at)>=a.effective_at)),0) AS "accountedCents",
      COALESCE((SELECT SUM(r.estimated_cost_cents) FROM provider_requests r
        WHERE r.provider=$1 AND r.environment='production' AND r.charge_state IN ('reserved','uncertain')),0) AS "reservedCents"
    FROM anchor a
  `, [provider, fallback?.observedAt ?? null, fallback?.cents ?? null]);
  if (!row) return;
  const movementsCents = Number(row.movementsCents);
  const accountedCents = Number(row.accountedCents);
  const reservedCents = Number(row.reservedCents);
  const availableCents = row.declaredCents + movementsCents - accountedCents - reservedCents;
  if (![movementsCents, accountedCents, reservedCents, availableCents].every(Number.isSafeInteger)) return;
  return { asOf: row.asOf, declaredCents: row.declaredCents, movementsCents, accountedCents, reservedCents, availableCents };
}

// The caller records an imported, synthetic or manually confirmed movement. This never contacts a provider.
export async function recordProviderBalanceMovement(db: PoolClient, movement: {
  provider: LedgerProvider; kind: 'opening_balance' | 'reconciliation' | 'credit' | 'adjustment' | 'refund';
  reference: string; amountCents: number; effectiveAt: Date;
}) {
  await lockProviderBalance(db, movement.provider);
  const result = await db.query(
    `INSERT INTO provider_balance_movements(provider,kind,reference,amount_cents,effective_at)
     VALUES($1,$2,$3,$4,$5) ON CONFLICT(provider,reference) DO NOTHING`,
    [movement.provider, movement.kind, movement.reference, movement.amountCents, movement.effectiveAt],
  );
  return result.rowCount === 1;
}

export async function reconcileProviderCharge(db: PoolClient, reconciliation: {
  provider: LedgerProvider; operationId: string; chargedCents: number; chargedAt: Date;
}) {
  await lockProviderBalance(db, reconciliation.provider);
  const charge = await db.query(
    `UPDATE provider_requests SET
      outcome=CASE WHEN outcome='reserved' THEN 'uncertain' ELSE outcome END,
      charge_state=CASE WHEN $3::int=0 THEN 'not_charged' ELSE 'confirmed' END,
      confirmed_cost_cents=NULLIF($3::int,0),financial_updated_at=clock_timestamp(),financial_effective_at=$4,
      finished_at=COALESCE(finished_at,clock_timestamp())
     WHERE provider=$1 AND operation_id=$2 AND environment='production'
       AND charge_state IN ('reserved','uncertain','estimated')`,
    [reconciliation.provider, reconciliation.operationId, reconciliation.chargedCents,reconciliation.chargedAt],
  );
  return charge.rowCount === 1;
}
