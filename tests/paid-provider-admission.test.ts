import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { PoolClient } from 'pg';
import { admitPaidProvider } from '../modules/jobs/infrastructure/paid-provider-admission.ts';

function mock(total?: string) {
  const calls: { sql: string; params: unknown[] }[] = [];
  const db = { async query(sql: string, params: unknown[]) {
    calls.push({ sql, params });
    return { rows: total === undefined ? [] : [{ total }] };
  } } as unknown as Pick<PoolClient, 'query'>;
  return { db, calls };
}

test('paid admission shares provider lock and counts both worker paths', async () => {
  const { db, calls } = mock('2');
  assert.equal(await admitPaidProvider(db, 'placadata'), true);
  assert.match(calls[0].sql, /paid-provider-admission/);
  assert.match(calls[1].sql, /commercial_report_components/);
  assert.match(calls[1].sql, /history_charge_reservations/);
  assert.match(calls[1].sql, /h\.provider IS NULL/);
  assert.deepEqual(calls.map(call => call.params), [['placadata'], ['placadata']]);
});

test('paid admission fails closed at capacity or on malformed count', async () => {
  for (const value of ['3', '4', '-1', 'NaN', undefined]) {
    const { db } = mock(value);
    assert.equal(await admitPaidProvider(db, 'credpro'), false);
  }
});
