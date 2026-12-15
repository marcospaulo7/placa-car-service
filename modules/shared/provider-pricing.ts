import type { PoolClient } from 'pg';
import type { LedgerProvider } from './provider-request-ledger.ts';

type Queryable = Pick<PoolClient, 'query'>;
export type ProviderUnitPrice = { group: string; costCents: number; effectiveFrom: Date };

export async function quoteProviderGroups(
  db: Queryable, provider: LedgerProvider, groups: readonly string[], at?: Date,
): Promise<{ costCents: number; unitPrices: ProviderUnitPrice[] } | undefined> {
  const requested = [...new Set(groups)].sort();
  if (!requested.length || requested.length > 20 || requested.some(group => !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(group))) return;

  const { rows } = await db.query<ProviderUnitPrice & { active: boolean }>(
    `SELECT p.group_code AS "group",p.unit_cost_cents AS "costCents",p.effective_from AS "effectiveFrom",p.active
     FROM unnest($2::text[]) AS requested(group_code)
     JOIN LATERAL (
       SELECT group_code,unit_cost_cents,effective_from,active FROM provider_pricing
       WHERE provider=$1 AND group_code=requested.group_code
         AND effective_from<=COALESCE($3::timestamptz,statement_timestamp())
       ORDER BY effective_from DESC LIMIT 1 FOR SHARE
     ) p ON true
     ORDER BY p.group_code`,
    [provider, requested, at ?? null],
  );
  if (rows.length !== requested.length || rows.some(row => !row.active)) return;
  const unitPrices = rows.map(({ group, costCents, effectiveFrom }) => ({ group, costCents, effectiveFrom }));
  const costCents = unitPrices.reduce((sum, row) => sum + row.costCents, 0);
  if (!Number.isSafeInteger(costCents) || costCents > 2_147_483_647) return;
  return { costCents, unitPrices };
}
