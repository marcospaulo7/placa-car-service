import type { PoolClient } from 'pg';

export const MAX_SLIDING_LIMIT = 10_000;

// PostgreSQL serializes conflicting UPSERTs on the same scope and subject.
// Use its clock so independent replicas share a rolling window.
export async function consumeSlidingWindow(
  db: Pick<PoolClient, 'query'>, scope: string, subjectHash: string, limit: number, windowSeconds: number,
): Promise<boolean> {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_SLIDING_LIMIT) throw Error('Invalid limit');
  if (!Number.isSafeInteger(windowSeconds) || windowSeconds < 1 || windowSeconds > 86400) throw Error('Invalid window');
  const result = await db.query(
    `INSERT INTO request_rate_sliding(scope,subject_hash,arrivals,updated_at)
     VALUES($1,$2,ARRAY[clock_timestamp()],clock_timestamp())
     ON CONFLICT(scope,subject_hash) DO UPDATE
     SET arrivals=ARRAY(
       SELECT hit FROM unnest(request_rate_sliding.arrivals) AS history(hit)
       WHERE hit > clock_timestamp()-$4::int*interval '1 second'
     ) || clock_timestamp(), updated_at=clock_timestamp()
     WHERE cardinality(ARRAY(
       SELECT hit FROM unnest(request_rate_sliding.arrivals) AS history(hit)
       WHERE hit > clock_timestamp()-$4::int*interval '1 second'
     )) < $3
     RETURNING scope`, [scope,subjectHash,limit,windowSeconds]);
  return result.rowCount === 1;
}

export async function purgeExpiredSlidingWindows(db: Pick<PoolClient, 'query'>) {
  await db.query(`DELETE FROM request_rate_sliding WHERE (scope,subject_hash) IN (
    SELECT scope,subject_hash FROM request_rate_sliding
    WHERE updated_at < clock_timestamp()-interval '24 hours'
    ORDER BY updated_at LIMIT 5000 FOR UPDATE SKIP LOCKED
  )`);
}
