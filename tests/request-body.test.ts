import assert from 'node:assert/strict';
import test from 'node:test';
import { readSmallJson } from '../modules/shared/request-body.ts';

test('enforces the actual streamed body limit without a length header', async () => {
  const request = new Request('http://localhost', { method: 'POST', body: '{"value":"' + 'x'.repeat(4096) + '"}' });
  assert.equal(await readSmallJson(request), null);
});

test('rejects malformed and non-object JSON and accepts a bounded object', async () => {
  for (const body of ['null', '[1]', '{"bad":']) {
    assert.equal(await readSmallJson(new Request('http://localhost', { method: 'POST', body })), null);
  }
  assert.deepEqual(await readSmallJson(new Request('http://localhost', {
    method: 'POST', body: '{"action":"history"}',
  })), { action: 'history' });
});
