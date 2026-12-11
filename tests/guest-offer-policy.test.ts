import assert from 'node:assert/strict';
import { test } from 'node:test';
import { guestOfferPolicy, type GuestProduct } from '../modules/orders/application/guest-offer-policy.ts';

const prices = { basic: 10, provenance: 190, complete: 300 };
const configuredPrice = (plan: GuestProduct) => prices[plan];
const ready = { emailAuth: true, providerCost: configuredPrice };
const commercial = {
  GUEST_COMMERCIAL_V1_ENABLED: 'true',
  GUEST_COMMERCIAL_V1_HISTORY_APPROVED: 'true',
  GUEST_HISTORY_CHECKOUT_ENABLED: 'true',
  GUEST_EMAIL_CHECKOUT_ENABLED: 'true',
};

test('disabled commercial V1 preserves the current Basic offer and optional legacy history', () => {
  assert.deepEqual(guestOfferPolicy({}, ready), {
    commercialV1: false, emailAccess: false, costs: { basic: 10 },
  });
  assert.deepEqual(guestOfferPolicy({ GUEST_HISTORY_CHECKOUT_ENABLED: 'true' }, ready).costs, prices);
});

test('commercial V1 sells only approved Procedência with email auth', () => {
  assert.deepEqual(guestOfferPolicy(commercial, ready), {
    commercialV1: true, emailAccess: true, costs: { provenance: 190 },
  });
  for (const key of ['GUEST_COMMERCIAL_V1_HISTORY_APPROVED', 'GUEST_HISTORY_CHECKOUT_ENABLED', 'GUEST_EMAIL_CHECKOUT_ENABLED']) {
    const result = guestOfferPolicy({ ...commercial, [key]: 'false' }, ready);
    assert.equal(result.emailAccess, true, key);
    assert.deepEqual(result.costs, {}, key);
  }
  assert.deepEqual(guestOfferPolicy(commercial, { ...ready, emailAuth: false }).costs, {});
});

test('commercial V1 depends on a confirmed history cost and works independently of Basic', () => {
  assert.deepEqual(guestOfferPolicy(commercial, { ...ready, providerCost: () => undefined }).costs, {});
  assert.deepEqual(guestOfferPolicy(commercial, {
    ...ready, providerCost: plan => plan === 'provenance' ? 190 : undefined,
  }).costs, { provenance: 190 });
});
