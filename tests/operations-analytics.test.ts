import assert from 'node:assert/strict';
import test from 'node:test';
import { browserCommerceEvents, sanitizeCommerceProperties } from '../modules/observability/analytics-schema.ts';
test('report feedback accepts only the consented enumerated dimensions',()=>{
  assert.ok(browserCommerceEvents.includes('report_feedback_submitted'));
  assert.deepEqual(sanitizeCommerceProperties({feedback:'helpful',plan:'technical',email:'demo@example.test',plate:'ABC1234',orderId:'test'},'browser',{}),{feedback:'helpful',plan:'technical'});
  assert.deepEqual(sanitizeCommerceProperties({feedback:'free text'},'browser',{}),{});
});
