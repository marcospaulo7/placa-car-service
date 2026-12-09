import assert from 'node:assert/strict';
import {test} from 'node:test';
import {freeLookupEnabled} from '../modules/consultations/application/lookup-release.ts';

test('free lookup is advertised only with the required local configuration',()=>{
  const configured = {
    OWNER_LOOKUP_ENABLED:'true',
    VEHICLE_PROVIDER:'placadata',
    PLACADATA_API_KEY:'test-only',
    PLACADATA_PLATE_LOOKUP_COST_CENTS:'10',
    REQUEST_GUARD_SECRET:'a'.repeat(32)
  };
  assert.equal(freeLookupEnabled(configured),true);
  assert.equal(freeLookupEnabled({}),false);
  for (const incomplete of [
    {OWNER_LOOKUP_ENABLED:'false'},
    {VEHICLE_PROVIDER:'mock'},
    {PLACADATA_API_KEY:' placeholder-example '},
    {PLACADATA_API_KEY:'  '},
    {PLACADATA_PLATE_LOOKUP_COST_CENTS:'0'},
    {PLACADATA_PLATE_LOOKUP_COST_CENTS:'1.5'},
    {REQUEST_GUARD_SECRET:'short'},
    {REQUEST_GUARD_SECRET:'PLACEHOLDER_REPLACE_WITH_A_RANDOM_SECRET'}
  ]) {
    assert.equal(freeLookupEnabled({...configured,...incomplete}),false);
  }
});
