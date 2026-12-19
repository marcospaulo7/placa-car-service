import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { PoolClient } from 'pg';
import { restrictedRuntimeRole } from '../modules/shared/database-role.ts';
test('runtime role check fails closed unless database confirms safe',async()=>{
  for (const [rows, safe] of [[[{safe:true}],true],[[{safe:false}],false],[[],false]] as const) {
    const db = {query:async()=>({rows})} as unknown as Pick<PoolClient,'query'>;
    assert.equal(await restrictedRuntimeRole(db),safe);
  }
});
