import assert from 'node:assert/strict';
import test from 'node:test';
import { createSecurityEventLimiter } from '../modules/observability/security-event-limiter.ts';

test('security event flood is capped at five per rolling minute', () => {
  let now = 0;
  const allow = createSecurityEventLimiter(() => now);
  for (let i = 0; i < 5; i++) assert.equal(allow('authorization_denied'), true);
  for (let i = 0; i < 10000; i++) assert.equal(allow('authorization_denied'), false);
  now = 59_999;
  assert.equal(allow('authorization_denied'), false);
  now = 60_000;
  assert.equal(allow('authorization_denied'), true);
});

test('one attack type cannot exhaust another security signal or financial events', () => {
  const allow = createSecurityEventLimiter(() => 0);
  for (let i = 0; i < 100; i++) allow('otp_validation_failed');
  assert.equal(allow('turnstile_validation_failed'), true);
  assert.equal(allow('rate_limit_exceeded'), true);
  assert.equal(allow('provider_circuit_breaker_opened'), true);
  assert.equal(allow('authorization_denied'), true);
  for (let i = 0; i < 100; i++) {
    assert.equal(allow('provider_charge_confirmed'), true);
    assert.equal(allow('payment_approved'), true);
  }
});

test('the rolling window does not admit a double burst at a minute boundary', () => {
  let now = 59_999;
  const allow = createSecurityEventLimiter(() => now);
  for (let i = 0; i < 5; i++) assert.equal(allow('rate_limit_exceeded'), true);
  now = 60_000;
  assert.equal(allow('rate_limit_exceeded'), false);
  now = 119_999;
  assert.equal(allow('rate_limit_exceeded'), true);
});
