import { database } from './db.ts';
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
  const explicitReserve = positiveCents(env.PLACADATA_PAID_RESERVE_CENTS) ?? 0;
  const technicalCost = positiveCents(env.PLACADATA_TECHNICAL_REPORT_COST_CENTS) ?? 0;
  const paidReserveCents = Math.max(explicitReserve, 2 * technicalCost);
  const observedAt = env.PLACADATA_BALANCE_AS_OF?.trim();
  if (!cents || cents > 2_147_483_647 || !paidReserveCents || paidReserveCents > cents ||
      !observedAt || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(observedAt) ||
      !Number.isFinite(Date.parse(observedAt)) || Date.parse(observedAt) > Date.now()) return;
  return {cents, paidReserveCents, observedAt};
}

export async function lockPlacadataBalance(db: PoolClient) {
  await db.query("SELECT pg_advisory_xact_lock(hashtextextended('guest-provider-budget', 0))");
}

// Call with the balance lock held. Conservatively include older holds that may still charge.
export async function remainingPlacadataBalance(db: PoolClient, balance: OperationalBalance) {
  if (await placadataBalanceBlocked(db, balance.observedAt)) return 0;
  const { rows: [usage] } = await db.query<{ cents: string }>(`
    SELECT COALESCE(SUM(cost_cents),0) AS cents FROM (
      SELECT cost_cents FROM vehicle_preview_reservations
      WHERE provider_code='placadata' AND (reserved_at >= $1 OR status='reserved')
      UNION ALL
      SELECT h.cost_cents FROM history_charge_reservations h JOIN jobs j ON j.id=h.job_id
      WHERE h.reserved_at >= $1 OR j.status='processing'
      UNION ALL
      SELECT p.cost_cents FROM provider_reservations p
      WHERE p.status='reserved' OR (p.status <> 'released' AND p.created_at >= $1)
      UNION ALL
      SELECT o.guest_provider_cost_cents FROM orders o
      WHERE o.guest_provider_cost_cents IS NOT NULL
        AND (o.status IN ('paid','processing')
          OR (o.status='pending' AND o.guest_checkout_expires_at > now()-interval '24 hours'))
        AND NOT EXISTS (SELECT 1 FROM jobs j JOIN history_charge_reservations h ON h.job_id=j.id
                        WHERE j.order_id=o.id AND j.kind='generate-report')
    ) AS exposure
  `, [balance.observedAt]);
  return balance.cents - Number(usage.cents);
}

export async function recordPlacadataBalanceFailure(error: unknown) {
  if (!(error instanceof PlacadataInsufficientBalance)) return;
  await database().query(
    `INSERT INTO placadata_balance_observation(singleton, observed_at, balance_cents, estimated_cost_cents)
     VALUES (true, clock_timestamp(), $1, $2)
     ON CONFLICT (singleton) DO UPDATE SET observed_at=EXCLUDED.observed_at,
       balance_cents=EXCLUDED.balance_cents, estimated_cost_cents=EXCLUDED.estimated_cost_cents`,
    [error.balanceCents ?? null, error.estimatedCostCents ?? null],
  );
}

export async function placadataBalanceBlocked(db: PoolClient, reconciledAt?: string) {
  const { rowCount } = await db.query(
    'SELECT 1 FROM placadata_balance_observation WHERE $1::timestamptz IS NULL OR observed_at >= $1',
    [reconciledAt ?? null],
  );
  return Boolean(rowCount);
}
