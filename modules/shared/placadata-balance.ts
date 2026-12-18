import { database } from './db.ts';
import { lockProviderBalance, providerAvailableBalance } from './provider-balance.ts';
import { PlacadataInsufficientBalance } from '../vehicles/infrastructure/placadata-billing.ts';
import type { PoolClient } from 'pg';
import { positiveCents } from '../vehicles/application/history-config.ts';

type OperationalBalance = {
  cents: number;
  paidReserveCents: number;
  observedAt: string;
};

export function placadataOperationalBalance(env: Readonly<Record<string, string | undefined>> = process.env): OperationalBalance | undefined {
  const cents = positiveCents(env.PLACADATA_OPERATIONAL_BALANCE_CENTS);
  const paidReserveCents = placadataPaidReserve(env);
  const observedAt = env.PLACADATA_BALANCE_AS_OF?.trim();
  if (!cents || cents > 2_147_483_647 || !paidReserveCents || paidReserveCents > cents ||
      !observedAt || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(observedAt) ||
      !Number.isFinite(Date.parse(observedAt)) || Date.parse(observedAt) > Date.now()) return;
  return {cents, paidReserveCents, observedAt};
}

export function placadataPaidReserve(env: Readonly<Record<string, string | undefined>> = process.env) {
  const reserveInput = env.PLACADATA_PAID_RESERVE_CENTS?.trim();
  const technicalInput = env.PLACADATA_TECHNICAL_REPORT_COST_CENTS?.trim();
  const explicitReserve = positiveCents(reserveInput);
  const technicalCost = positiveCents(technicalInput);
  if ((reserveInput && explicitReserve === undefined) || (technicalInput && technicalCost === undefined)) return;
  const reserve = Math.max(explicitReserve ?? 0, 2 * (technicalCost ?? 0));
  return reserve > 0 && reserve <= 2_147_483_647 ? reserve : undefined;
}

export async function lockPlacadataBalance(db: PoolClient) {
  await lockProviderBalance(db, 'placadata');
}

// Call with the balance lock held. Conservatively include older holds that may still charge.
export async function remainingPlacadataBalance(db: PoolClient, fallback?: OperationalBalance) {
  const balance = await providerAvailableBalance(db, 'placadata', fallback);
  if (!balance || await placadataBalanceBlocked(db, balance.asOf)) return 0;
  const { rows: [usage] } = await db.query<{ cents: string }>(`
    SELECT COALESCE(SUM(cost_cents),0) AS cents FROM (
      SELECT v.cost_cents FROM vehicle_preview_reservations v
      LEFT JOIN provider_requests r ON r.operation_id=v.id
      WHERE v.provider_code='placadata' AND r.operation_id IS NULL
        AND (v.reserved_at >= $1 OR v.status='reserved' OR v.status='unavailable')
      UNION ALL
      SELECT COALESCE(q.placadata_cost_cents,h.cost_cents) FROM history_charge_reservations h JOIN jobs j ON j.id=h.job_id
      LEFT JOIN commercial_full_order_quotes q ON q.order_id=j.order_id
      WHERE (h.reserved_at >= $1 OR j.status='processing')
        AND NOT EXISTS (SELECT 1 FROM provider_requests r WHERE r.order_id=j.order_id
                        AND r.provider='placadata' AND r.environment='production')
      UNION ALL
      SELECT p.cost_cents FROM provider_reservations p
      WHERE COALESCE(p.provider_code,'placadata')='placadata'
        AND (p.status IN ('reserved','uncertain') OR (p.status <> 'released' AND p.created_at >= $1))
      UNION ALL
      SELECT COALESCE(q.placadata_cost_cents,o.guest_provider_cost_cents) FROM orders o
      LEFT JOIN commercial_full_order_quotes q ON q.order_id=o.id
      WHERE o.guest_provider_cost_cents IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM provider_requests r WHERE r.order_id=o.id
                        AND r.provider='placadata' AND r.environment='production')
        AND (o.status IN ('paid','processing')
          OR (o.status='pending' AND o.guest_checkout_expires_at > now()-interval '24 hours'))
        AND NOT EXISTS (SELECT 1 FROM jobs j JOIN history_charge_reservations h ON h.job_id=j.id
                        WHERE j.order_id=o.id AND j.kind='generate-report')
    ) AS exposure
  `, [balance.asOf]);
  return balance.availableCents - Number(usage.cents);
}

export async function recordPlacadataBalanceFailure(error: unknown) {
  if (!(error instanceof PlacadataInsufficientBalance)) return;
  const db = await database().connect();
  try {
    await db.query('BEGIN');
    await lockPlacadataBalance(db);
    await db.query(
      `INSERT INTO placadata_balance_observation(singleton, observed_at, balance_cents, estimated_cost_cents,covered_by_package)
       VALUES (true, clock_timestamp(), $1, $2, $3)
       ON CONFLICT (singleton) DO UPDATE SET observed_at=EXCLUDED.observed_at,
         balance_cents=EXCLUDED.balance_cents, estimated_cost_cents=EXCLUDED.estimated_cost_cents,
         covered_by_package=EXCLUDED.covered_by_package`,
      [error.balanceCents ?? null, error.estimatedCostCents ?? null, error.coveredByPackage ?? null],
    );
    await db.query('COMMIT');
  } catch (writeError) {
    await db.query('ROLLBACK');
    throw writeError;
  } finally {
    db.release();
  }
}

export async function placadataBalanceBlocked(db: PoolClient, reconciledAt?: string) {
  const { rowCount } = await db.query(
    `SELECT 1 FROM placadata_balance_observation
     WHERE observed_at >= COALESCE(GREATEST($1::timestamptz, (
       SELECT MAX(effective_at) FROM provider_balance_movements
       WHERE provider='placadata' AND kind IN ('opening_balance','reconciliation') AND effective_at<=statement_timestamp()
     )), '-infinity'::timestamptz)`,
    [reconciledAt ?? null],
  );
  return Boolean(rowCount);
}
