import assert from 'node:assert/strict';
import test from 'node:test';
import { hasOwnerLookupAccess } from '../modules/consultations/application/owner-access.ts';

test('requires the configured owner token before authorizing a lookup', () => {
  const token = 'a'.repeat(64);
  assert.equal(hasOwnerLookupAccess('Bearer ' + token, token), true);
  assert.equal(hasOwnerLookupAccess(null, token), false);
  assert.equal(hasOwnerLookupAccess('Bearer ' + 'b'.repeat(64), token), false);
  assert.equal(hasOwnerLookupAccess('Bearer ' + token + 'x', token), false);
  assert.equal(hasOwnerLookupAccess('Bearer ' + token, ''), false);
  assert.equal(hasOwnerLookupAccess('Bearer PLACEHOLDER', 'PLACEHOLDER'), false);
});
