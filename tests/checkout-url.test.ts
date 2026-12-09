import assert from 'node:assert/strict';
import test from 'node:test';
import { checkoutMode, checkoutUrl, preferenceUrl } from '../modules/payments/domain/checkout-url.ts';

test('sandbox checkout never falls back to a production payment link', () => {
  const production = 'https://www.mercadopago.com.br/checkout/v1/redirect';
  const sandbox = 'https://sandbox.mercadopago.com.br/checkout/v1/redirect';
  assert.equal(preferenceUrl({ init_point: production, sandbox_init_point: sandbox }, 'sandbox'), sandbox);
  assert.equal(preferenceUrl({ init_point: production, sandbox_init_point: sandbox }, 'production'), production);
  assert.throws(() => preferenceUrl({ init_point: production }, 'sandbox'), /INVALID_PREFERENCE/);
  assert.throws(() => checkoutUrl(production, 'sandbox'), /INVALID_PREFERENCE/);
  assert.throws(() => checkoutUrl(sandbox, 'production'), /INVALID_PREFERENCE/);
  assert.throws(() => checkoutMode(undefined), /INVALID_CHECKOUT_MODE/);
});

test('only reconciles a payment for the order mode enabled on the backend', async () => {
  const { paymentMatchesCheckout } = await import('../modules/payments/domain/checkout-url.ts');
  assert.equal(paymentMatchesCheckout({ live_mode: false }, 'sandbox', 'sandbox'), true);
  assert.equal(paymentMatchesCheckout({ live_mode: true }, 'production', 'production'), true);
  assert.equal(paymentMatchesCheckout({ live_mode: true }, 'sandbox', 'sandbox'), false);
  assert.equal(paymentMatchesCheckout({ live_mode: false }, 'sandbox', 'production'), false);
  assert.equal(paymentMatchesCheckout({}, 'sandbox', 'sandbox'), false);
  assert.equal(paymentMatchesCheckout({ live_mode: false }, null, 'sandbox'), false);
});
