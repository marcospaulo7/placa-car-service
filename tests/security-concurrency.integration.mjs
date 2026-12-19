import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { registerHooks } from 'node:module';

const databaseUrl = new URL(process.env.DATABASE_URL ?? 'postgres://invalid.invalid');
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(databaseUrl.hostname),
  'Use a migrated disposable PostgreSQL instance on loopback');

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (error.code !== 'ERR_MODULE_NOT_FOUND' || !specifier.startsWith('.') || specifier.endsWith('.ts')) throw error;
      return nextResolve(specifier + '.ts', context);
    }
  },
});

const { allowRequest, requestDigest, subjectDigest } = await import('../modules/shared/request-guards.ts');
const { database } = await import('../modules/shared/db.ts');
const { claimPaymentNotification, finishPaymentNotification } = await import('../modules/payments/infrastructure/webhook-receipts.ts');

try {
  const hash = requestDigest(randomUUID());
  const accepted = await Promise.all(Array.from({ length: 12 }, () => allowRequest('security-fixture', hash, 3, 900)));
  assert.equal(accepted.filter(Boolean).length, 3);
  // The next calendar bucket cannot grant a second burst. Age only one of the admissions.
  const { rows: [{ arrivals }] } = await database().query(
    'SELECT arrivals FROM request_rate_sliding WHERE scope=$1 AND subject_hash=$2',['security-fixture',hash]);
  assert.equal(arrivals.length,3);
  await database().query(`UPDATE request_rate_sliding SET arrivals=ARRAY[
    clock_timestamp()-interval '901 seconds',clock_timestamp(),clock_timestamp()]
    WHERE scope=$1 AND subject_hash=$2`,['security-fixture',hash]);
  assert.equal(await allowRequest('security-fixture',hash,3,900),true);
  assert.equal(await allowRequest('security-fixture',hash,3,900),false);

  const notify = requestDigest(randomUUID());
  const claims = await Promise.all(Array.from({ length: 12 }, () => claimPaymentNotification(notify)));
  const active = claims.filter(claim => claim.token);
  assert.equal(active.length, 1);
  assert.equal(claims.filter(claim => claim.responseStatus === 503).length, 11);

  await finishPaymentNotification(notify, active[0].token, 503);
  const retry = await claimPaymentNotification(notify);
  assert.ok(retry.token);
  await finishPaymentNotification(notify, retry.token, 204);
  assert.deepEqual(await claimPaymentNotification(notify), { token: null, responseStatus: 204 });
  const fixtureSecret = 'z'.repeat(32);
  Object.assign(process.env, {
    EMAIL_AUTH_SECRET: fixtureSecret, EMAIL_ENABLED: 'true', EMAIL_PROVIDER: 'resend',
    RESEND_API_KEY: 'offline-fixture', EMAIL_FROM: 'reports@example.invalid',
  });
  const codes = new Map();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    assert.equal(String(url), 'https://api.resend.com/emails');
    const message = JSON.parse(options.body);
    codes.set(message.to[0], /\b\d{6}\b/.exec(message.text)?.[0]);
    return Response.json({ id: 'offline-fixture' });
  };
  try {
    const { requestEmailChallenge, verifyEmailChallenge } = await import('../modules/auth/email-challenge.ts');
    const address = `security-${randomUUID()}@example.invalid`;
    await requestEmailChallenge(address);
    const otp = codes.get(address);
    assert.match(otp, /^\d{6}$/);
    const verifications = await Promise.all([verifyEmailChallenge(address, otp), verifyEmailChallenge(address, otp)]);
    assert.equal(verifications.filter(Boolean).length, 1);

    const expired = `expired-${randomUUID()}@example.invalid`;
    await requestEmailChallenge(expired);
    await database().query("UPDATE email_auth_challenges SET issued_at=now()-interval '6 minutes', expires_at=now()-interval '1 second' WHERE email_hash=$1",
      [subjectDigest('email-auth:' + expired, fixtureSecret)]);
    assert.equal(await verifyEmailChallenge(expired, codes.get(expired)), null);

    const { POST: guestOrders } = await import('../app/api/v1/guest-orders/route.ts');
    const orderId = randomUUID();
    const request = (body, emailSession) => new Request('http://localhost/api/v1/guest-orders', {
      method: 'POST',
      headers: { 'x-placa-session': 'x'.repeat(43), ...(emailSession && { 'x-placa-email-session': emailSession }) },
      body: JSON.stringify(body),
    });
    process.env.REQUEST_GUARD_SECRET = fixtureSecret;
    assert.equal((await guestOrders(request({ action: 'view', orderId }))).status, 401);
    const session = verifications.find(Boolean).session;
    const { rows: [consultation] } = await database().query(`
      INSERT INTO consultations(plate,status) VALUES ('ABC1D23','ready') RETURNING id`);
    await database().query(`
      INSERT INTO orders(id,consultation_id,product_code,email,price_cents,status,guest_access_hash,guest_email_access)
      VALUES ($1,$2,'basic','other@example.invalid',190,'ready',$3,true)`,
      [orderId, consultation.id, requestDigest(randomUUID())]);
    assert.equal((await guestOrders(request({ action: 'view', orderId }, session))).status, 404);
    const history = await guestOrders(request({ action: 'history' }, session));
    assert.deepEqual(await history.json(), { orders: [] });

    const { POST: webhook } = await import('../app/api/v1/webhooks/mercado-pago/route.ts');
    Object.assign(process.env, { PAYMENTS_ENABLED: 'true', MP_COLLECTOR_ID: '123', MP_WEBHOOK_SECRET: fixtureSecret });
    assert.equal((await webhook(new Request('http://localhost/api/v1/webhooks/mercado-pago?data.id=123', {
      method: 'POST', headers: { 'x-signature': 'invalid', 'x-request-id': 'offline-fixture' },
    }))).status, 401);
    assert.equal((await guestOrders(request({
      action: 'checkout', plate: 'ABC1D23', product: 'technical', key: randomUUID(), priceCents: 1,
    }, session))).status, 400);
  } finally {
    globalThis.fetch = originalFetch;
  }
  const { vehiclePreviewConfiguration } = await import('../modules/consultations/application/preview-release.ts');
  const { previewVehicle } = await import('../modules/consultations/application/vehicle-preview.ts');
  const preview = vehiclePreviewConfiguration({
    VEHICLE_PREVIEW_ENABLED: 'true', VEHICLE_PREVIEW_PROVIDER: 'api_placas',
    REQUEST_GUARD_SECRET: fixtureSecret, VEHICLE_PREVIEW_BFF_SECRET: fixtureSecret,
    VEHICLE_PREVIEW_TURNSTILE_SECRET: 'offline-fixture', VEHICLE_PREVIEW_TURNSTILE_SITE_KEY: 'offline-fixture',
    VEHICLE_PREVIEW_TURNSTILE_HOSTNAME: 'example.invalid', API_PLACAS_KEY: 'offline-fixture',
    API_PLACAS_LOOKUP_COST_CENTS: '3', API_PLACAS_COMMERCIAL_APPROVED: 'true',
    VEHICLE_PREVIEW_DAILY_LIMIT_CENTS: '3', VEHICLE_PREVIEW_MONTHLY_LIMIT_CENTS: '3',
  });
  assert.ok(preview);
  await database().query(`INSERT INTO provider_pricing(provider,group_code,effective_from,unit_cost_cents,active)
    VALUES ('api_placas','basico',now()-interval '1 minute',3,true) ON CONFLICT DO NOTHING`);
  await database().query(`INSERT INTO provider_balance_movements(provider,kind,reference,amount_cents,effective_at)
    VALUES ('api_placas','opening_balance',$1,100,now())`, [randomUUID()]);
  let providerCalls = 0;
  globalThis.fetch = async url => {
    assert.equal(String(url), 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
    return Response.json({ success: true, hostname: 'example.invalid', action: 'vehicle_preview' });
  };
  try {
    preview.binding.provider = {
      async identify() {
        providerCalls++;
        throw Error('Synthetic provider timeout');
      },
    };
    const attempts = await Promise.all(['ABC1D23','ABC1D23','ABC1D24'].map((plate, index) =>
      previewVehicle(plate, 'a'.repeat(43), '192.0.2.' + (index + 1), randomUUID(), preview),
    ));
    assert.equal(providerCalls, 1);
    assert.ok(attempts.some(attempt => attempt.status === 'limited'));
    const { rows } = await database().query(`
      SELECT estimated_cost_cents, charge_state FROM provider_requests
      WHERE plan='free' AND provider='api_placas'`);
    assert.deepEqual(rows, [{ estimated_cost_cents: 3, charge_state: 'uncertain' }]);
  } finally {
    globalThis.fetch = originalFetch;
  }
  const { reconcileApprovedPayment } = await import('../modules/payments/infrastructure/reconcile.ts');
  const { reconcileReversal } = await import('../modules/payments/infrastructure/refunds.ts');
  const { rows: [fixtureOrder] } = await database().query(`
    WITH c AS (INSERT INTO consultations(plate,status) VALUES ('ABC1D23','pending') RETURNING id)
    INSERT INTO orders(consultation_id,product_code,email,price_cents,status)
    SELECT id,'basic','payments-fixture@example.invalid',190,'pending' FROM c RETURNING id`);
  const payment = { id: randomUUID(), external_reference: fixtureOrder.id, status: 'approved',
    currency_id: 'BRL', transaction_amount: 1.90 };
  for (const invalid of [{ transaction_amount: 1.89 }, { currency_id: 'USD' }, { status: 'pending' }]) {
    assert.equal(await reconcileApprovedPayment({ ...payment, ...invalid }), false);
  }
  const duplicatePayments = await Promise.all([reconcileApprovedPayment(payment), reconcileApprovedPayment(payment)]);
  assert.deepEqual(duplicatePayments, [true, true]);
  const { rows: [{ total }] } = await database().query(
    "SELECT count(*)::int AS total FROM jobs WHERE order_id=$1 AND kind='generate-report'", [fixtureOrder.id],
  );
  assert.equal(total, 1);
  assert.equal(await reconcileReversal({ ...payment, status: 'charged_back' }), true);
  assert.equal(await reconcileApprovedPayment(payment), true);
  assert.equal((await database().query('SELECT status FROM orders WHERE id=$1', [fixtureOrder.id])).rows[0].status,
    'refunded');
  const { providerCircuitOpen } = await import('../modules/shared/provider-circuit.ts');
  assert.equal(await providerCircuitOpen(database(), 'placadata'), false);
  await database().query(`
    INSERT INTO provider_requests(operation_id,provider,endpoint,groups,plan,environment,outcome,charge_state,estimated_cost_cents,finished_at)
    SELECT gen_random_uuid(),'placadata','vehicle_identity',ARRAY['placa'],'free','production','uncertain','uncertain',10,now()-interval '1 second'
    FROM generate_series(1,3)`);
  assert.equal(await providerCircuitOpen(database(), 'placadata'), true);
  assert.equal(await providerCircuitOpen(database(), 'credpro'), false);
  await database().query(`
    INSERT INTO provider_requests(operation_id,provider,endpoint,groups,plan,environment,outcome,charge_state,estimated_cost_cents,finished_at)
    VALUES (gen_random_uuid(),'placadata','vehicle_identity',ARRAY['placa'],'free','production','succeeded','estimated',10,now())`);
  assert.equal(await providerCircuitOpen(database(), 'placadata'), false);
  console.log('Concorrência validada: 3/12 operações admitidas, uma única notificação em processamento e retry transitório.');
} finally {
  await database().end();
}
