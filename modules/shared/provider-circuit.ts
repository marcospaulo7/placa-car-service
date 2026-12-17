import type { PoolClient } from 'pg';

export async function providerCircuitOpen(
  db: Pick<PoolClient, 'query'>, provider: 'placadata' | 'credpro' | 'api_placas',
) {
  const { rows: [result] } = await db.query<{ open: boolean }>(`
    SELECT count(*)=3 AND bool_and(outcome IN ('failed','uncertain','insufficient_balance')) AS open
    FROM (
      SELECT outcome FROM provider_requests
      WHERE provider=$1 AND environment='production' AND finished_at>=clock_timestamp()-interval '5 minutes'
      ORDER BY finished_at DESC,operation_id DESC LIMIT 3
    ) recent`, [provider]);
  return result?.open === true;
}
