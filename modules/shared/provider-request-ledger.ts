import type { PoolClient } from 'pg';
import { database } from './db.ts';

type Queryable = Pick<PoolClient, 'query'>;
export type LedgerProvider = 'placadata' | 'api_placas' | 'credpro';
type ProviderPlan = 'free' | 'basic' | 'technical' | 'provenance' | 'complete' | 'full';

type RequestStart = {
  operationId: string;
  provider: LedgerProvider;
  endpoint: string;
  groups: readonly string[];
  plan: ProviderPlan;
  environment: 'production' | 'sandbox';
  estimatedCostCents: number;
};

type RequestResult = {
  outcome: 'succeeded' | 'not_found' | 'insufficient_balance' | 'failed' | 'uncertain';
  chargeState: 'estimated' | 'confirmed' | 'not_charged' | 'uncertain';
  confirmedCostCents?: number;
  httpStatus?: number;
  durationMs?: number;
};

export async function beginProviderRequest(db: Queryable, request: RequestStart) {
  if (request.groups.some(group => !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(group))) {
    throw Error('INVALID_PROVIDER_GROUPS');
  }
  const groups = [...new Set(request.groups)].sort();
  const result = await db.query(
    `INSERT INTO provider_requests(operation_id,provider,endpoint,groups,plan,environment,estimated_cost_cents)
     VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(operation_id) DO NOTHING`,
    [request.operationId, request.provider, request.endpoint, groups, request.plan, request.environment, request.estimatedCostCents],
  );
  return result.rowCount === 1;
}

export async function finishProviderRequest(operationId: string, result: RequestResult, db: Queryable = database()) {
  const updated = await db.query(
    `UPDATE provider_requests SET outcome=$2,charge_state=$3,confirmed_cost_cents=$4,
       http_status=$5,duration_ms=$6,finished_at=clock_timestamp()
     WHERE operation_id=$1 AND outcome='reserved'`,
    [operationId, result.outcome, result.chargeState, result.confirmedCostCents ?? null,
      result.httpStatus ?? null, result.durationMs ?? null],
  );
  return updated.rowCount === 1;
}
