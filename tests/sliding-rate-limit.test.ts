import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { PoolClient } from 'pg';
import { consumeSlidingWindow, purgeExpiredSlidingWindows } from '../modules/shared/sliding-rate-limit.ts';

function mock(rowCount: number) {
  const calls: { sql: string; params: unknown[] | undefined }[] = [];
  const db = { async query(sql: string, params?: unknown[]) {
    calls.push({ sql, params }); return { rowCount };
  } } as unknown as Pick<PoolClient,'query'>;
  return { db, calls };
}
test('sliding admission uses one atomic keyed UPSERT and relative cutoff', async () => {
  const { db, calls } = mock(1);
  assert.equal(await consumeSlidingWindow(db,'preview','synthetic',5,3600),true);
  assert.equal(calls.length,1);
  assert.match(calls[0].sql,/ON CONFLICT\(scope,subject_hash\) DO UPDATE/);
  assert.match(calls[0].sql,/clock_timestamp\(\)-\$4::int\*interval/);
  assert.match(calls[0].sql,/cardinality/);
  assert.deepEqual(calls[0].params,['preview','synthetic',5,3600]);
});
test('rejection and invalid configurations fail closed', async () => {
  const { db, calls } = mock(0);
  assert.equal(await consumeSlidingWindow(db,'preview','synthetic',5,60),false);
  for (const [limit, seconds] of [[0,60],[10001,60],[5,0],[5,86401],[1.5,60]]) {
    await assert.rejects(consumeSlidingWindow(db,'preview','synthetic',limit,seconds));
  }
  assert.equal(calls.length,1);
});
test('retention is bounded and skips locked rows', async () => {
  const { db, calls } = mock(0);
  await purgeExpiredSlidingWindows(db);
  assert.match(calls[0].sql,/LIMIT 5000 FOR UPDATE SKIP LOCKED/);
});
