import test from 'node:test';
import assert from 'node:assert/strict';
import { brandedEmail } from '../modules/notifications/domain/branded-email.ts';
test('email escapes dynamic content, preserves text and contains no external tracking assets',()=>{
  const html=brandedEmail('<b>Seu código</b>','Código: 123456\n\n<script>alert(1)</script> & "');
  assert.match(html,/123456/);
  assert.match(html,/&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html,/&lt;b&gt;Seu código&lt;\/b&gt;/);
  assert.doesNotMatch(html,/<script>|<img|<iframe/);
});
