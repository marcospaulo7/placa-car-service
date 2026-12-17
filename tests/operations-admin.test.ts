import assert from 'node:assert/strict';
import test from 'node:test';
import { adminEnabled, adminEmailAllowed } from '../modules/observability/admin-auth.ts';

const env = { FEATURE_OPERATIONS_ADMIN_ENABLED:'true', OPERATIONS_ADMIN_EMAIL:'owner@example.test', OPERATIONS_ADMIN_BFF_SECRET:'x'.repeat(48) };
test('operations admin fails closed unless explicitly configured', () => {
  assert.equal(adminEnabled({}), false);
  assert.equal(adminEnabled({...env, FEATURE_OPERATIONS_ADMIN_ENABLED:'false'}), false);
  assert.equal(adminEnabled({...env, OPERATIONS_ADMIN_BFF_SECRET:'PLACEHOLDER'.repeat(5)}), false);
  assert.equal(adminEnabled({...env, OPERATIONS_ADMIN_EMAIL:'*@example.test'}), false);
  assert.equal(adminEnabled({...env, OPERATIONS_ADMIN_EMAIL:'one@example.test,two@example.test'}), false);
});
test('only exact verified email identity can be authorized', () => {
  assert.equal(adminEmailAllowed('owner@example.test',env),true);
  for (const value of [null,undefined,'other@example.test','owner@example.test.evil','other+owner@example.test']) assert.equal(adminEmailAllowed(value,env),false);
});
