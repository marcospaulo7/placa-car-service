import { trackServerCommerceEvent } from '../../observability/posthog';
import { commercialV2Enabled } from '../../catalog/application/commercial-plans';
import { randomBytes } from 'node:crypto';
import { emailAuthConfigured } from '../../auth/email-session';
import { vehiclePreviewEnabled } from '../../consultations/application/vehicle-preview';
import { guestOrdersEnabled } from './guest-config';
import { guestOfferPolicy, type GuestProduct } from './guest-offer-policy.ts';
import { fullCheckoutConfigured, fullSalePlan, reserveFullCapacity, storeFullQuote } from './full-checkout';
import { technicalCheckoutConfigured, technicalSalePlan } from './technical-checkout';
import { reserveGuestCapacity } from './guest-capacity';
import { database } from '../../shared/db';
import { requestDigest } from '../../shared/request-guards';
import { mercadoPago } from '../../payments/infrastructure/mercado-pago';
import { recordCheckoutOutcome } from '../../observability/preview-events';
import { checkoutUrl, preferenceUrl } from '../../payments/domain/checkout-url';
import { vehicleLookupConfiguration } from '../../consultations/application/lookup-release';
import { commercialReportConfiguration } from '../../vehicles/application/commercial-report-config';
import { placadataOperationalBalance } from '../../shared/placadata-balance';
import { historyConfiguration, positiveCents } from '../../vehicles/application/history-config';

export { guestProducts, type GuestProduct } from './guest-offer-policy.ts';
type Input = {
  plate: string; product: GuestProduct | 'technical' | 'full'; key: string; owner: string; verifiedEmail: string; previewReceipt?: { hash: string; issuedDay: string };
  attribution?: { first_cta_field: string; last_cta_field: string };
  analyticsId?: string | null;
  expectedPriceCents?: number;
  offer?: { kind: 'new' | 'upgrade'; orderId: string };
};

export function guestProviderCost(product: GuestProduct) {
  if (product === 'basic') {
    const vehicle = vehicleLookupConfiguration();
    return vehicle?.code === 'placadata' ? vehicle.costCents : undefined;
  }
  const history = historyConfiguration(process.env);
  const max = positiveCents(process.env.HISTORY_MAX_COST_CENTS);
  if (process.env.HISTORY_LOOKUP_ENABLED !== 'true' || history?.provider !== 'placadata' || !max) return;
  const cost = history[product];
  return cost !== undefined && cost <= max ? cost : undefined;
}

export function guestPurchaseOptions() {
  const emailAuth = emailAuthConfigured();
  const vehiclePreview = vehiclePreviewEnabled();
  const cap = positiveCents(process.env.GUEST_DAILY_PROVIDER_LIMIT_CENTS);
  const commercialRequested = process.env.GUEST_COMMERCIAL_V1_ENABLED === 'true';
  const report = commercialRequested ? commercialReportConfiguration() : undefined;
  const balance = report ? placadataOperationalBalance() : undefined;
  const commercialV2 = commercialV2Enabled();
  const policy = guestOfferPolicy(process.env, {
    emailAuth,
    providerCost(product) {
      if (commercialV2) return undefined;
      const cost = commercialRequested
        ? product === 'provenance' && balance && report && balance.cents >= report.costCents ? report.costCents : undefined
        : guestProviderCost(product);
      return cap && cost !== undefined && cost <= cap ? cost : undefined;
    },
  });
  const checkoutConfigured = guestOrdersEnabled({ ...process.env, GUEST_ORDERS_ENABLED: 'true' }) &&
    Object.keys(policy.costs).length > 0;
  return { ...policy, commercialV2, emailAuth, vehiclePreview, checkoutConfigured, coverage: report?.coverage };
}

export async function guestCheckout(input: Input) {
  const options = guestPurchaseOptions();
  const technical = input.product === 'technical';
  const full = input.product === 'full';
  const commercial = technical || full;
  const commercialV1 = !commercial && options.commercialV1;
  const legacyCost = input.product === 'technical' || input.product === 'full' ? undefined : options.costs[input.product];
  if (commercial ? !(technical ? technicalCheckoutConfigured() : fullCheckoutConfigured()) || input.offer
    : !guestOrdersEnabled() || !options.checkoutConfigured || legacyCost === undefined) throw Error('OFFER_UNAVAILABLE');
  if (!input.verifiedEmail) throw Error('EMAIL_AUTH_REQUIRED');
  const key = requestDigest('guest:' + input.owner + ':' + input.key);
  const fingerprint = requestDigest(JSON.stringify(commercial
    ? [input.plate, input.product, input.verifiedEmail, input.expectedPriceCents]
    : commercialV1 ? [input.plate, input.product, input.offer, input.verifiedEmail, 'commercial-report']
    : [input.plate, input.product, input.offer, input.verifiedEmail]));
  const accessHash = requestDigest(randomBytes(32).toString('base64url'));
  const db = await database().connect();
  let order: { id: string; price_cents: number; checkout_state: string; checkout_url: string; checkout_request_hash: string; status: string; guest_checkout_expires_at: Date; payment_open: boolean };
  try {
    await db.query('BEGIN');
    await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [key]);
    const existing = await db.query<typeof order>(
      'SELECT id,price_cents,checkout_state,checkout_url,checkout_request_hash,status,guest_checkout_expires_at,(guest_checkout_expires_at > now()) AS payment_open FROM orders WHERE checkout_key_hash=$1 AND created_at > now()-interval \'30 days\' FOR UPDATE',
      [key],
    );
    const { rows: [product] } = await db.query<{ price_cents: number }>(
      'SELECT price_cents FROM products WHERE code=$1 AND active FOR SHARE', [input.product],
    );
    if (!product) throw Error('OFFER_UNAVAILABLE');
    if (commercial && input.expectedPriceCents !== product.price_cents) throw Error('PRICE_CHANGED');
    const technicalPlan = technical ? await technicalSalePlan(db, product.price_cents) : undefined;
    const fullPlan = full ? await fullSalePlan(db, product.price_cents) : undefined;
    const cost = fullPlan?.costCents ?? technicalPlan?.costCents ?? legacyCost;
    if (cost === undefined || product.price_cents <= cost) throw Error('OFFER_UNAVAILABLE');
    if (existing.rows.length) {
      order = existing.rows[0];
      if (order.checkout_request_hash !== fingerprint) throw Error('ORDER_CONFLICT');
      if (order.price_cents <= cost || (commercial && order.price_cents !== product.price_cents)) {
        throw Error('OFFER_UNAVAILABLE');
      }
      if (order.checkout_state === 'created' && order.status === 'pending' && order.payment_open) {
        await db.query('COMMIT');
        return { id: order.id, url: checkoutUrl(order.checkout_url, 'production'), priceCents: order.price_cents };
      }
      throw Error('ORDER_UNAVAILABLE');
    }
    let priceCents = product.price_cents;
    let upgradeFrom: string | null = null;
    if (input.offer) {
      const { rows: [source] } = await db.query<{ id: string; plate: string; product_code: string; price_cents: number }>(
        `SELECT o.id,c.plate,o.product_code,o.price_cents
         FROM orders o JOIN consultations c ON c.id=o.consultation_id
         JOIN reports r ON r.order_id=o.id AND r.expires_at > now()
         WHERE o.id=$1 AND o.guest_access_hash IS NOT NULL
           AND o.guest_email_access AND o.email=$2
           AND o.status='ready' AND o.created_at > now()-interval '30 days'
           AND EXISTS(SELECT 1 FROM payments p WHERE p.order_id=o.id AND p.status='approved'
             AND p.amount_cents=o.price_cents AND p.refunded_cents=0)
         FOR UPDATE OF o`, [input.offer.orderId, input.verifiedEmail],
      );
      if (!source) throw Error('OFFER_UNAVAILABLE');
      if (input.offer.kind === 'upgrade') {
        if (source.plate !== input.plate || source.product_code !== 'basic' || input.product !== 'provenance') {
          throw Error('OFFER_UNAVAILABLE');
        }
        upgradeFrom = source.id;
        priceCents -= source.price_cents;
      } else {
        if (source.plate === input.plate) throw Error('OFFER_UNAVAILABLE');
        priceCents = Math.round(priceCents * 88 / 100);
      }
    }
    if ((commercialV1 || commercial) && !input.offer && !input.previewReceipt) throw Error('PREVIEW_REQUIRED');
    if (priceCents <= cost) throw Error('OFFER_UNAVAILABLE');
    if (fullPlan) await reserveFullCapacity(db, fullPlan);
    else await reserveGuestCapacity(db, cost, commercialV1 || commercial);
    const { rows: [consultation] } = await db.query<{id: string}>(
      "INSERT INTO consultations(plate,status,owner_hash) VALUES($1,'pending',$2) RETURNING id", [input.plate, input.owner],
    );
    const created = await db.query<typeof order>(
      `INSERT INTO orders(consultation_id,product_code,price_cents,status,owner_hash,checkout_key_hash,
        checkout_request_hash,checkout_mode,checkout_state,guest_access_hash,upgrade_from,guest_provider_cost_cents,guest_checkout_expires_at,email,guest_email_access,guest_commercial_v1,guest_preview_receipt_hash,guest_preview_receipt_day,guest_commercial_report,guest_analytics_id,guest_technical_groups,guest_cta_attribution)
       VALUES($1,$2,$3,'pending',$4,$5,$6,'production','creating',$7,$8,$9,now()+interval '30 minutes',$10,$11,$12,$13,$14,$12,$15,$16,$17)
       RETURNING id,price_cents,guest_checkout_expires_at`,
      [consultation.id, input.product, priceCents, input.owner, key, fingerprint, accessHash, upgradeFrom, cost, input.verifiedEmail, true,
        commercialV1,
        commercialV1 || commercial ? input.previewReceipt?.hash ?? null : null,
        commercialV1 || commercial ? input.previewReceipt?.issuedDay ?? null : null, input.analyticsId ?? null,
        (fullPlan ?? technicalPlan)?.groups ?? null, input.analyticsId ? input.attribution ?? null : null],
    );
    order = created.rows[0];
    if (fullPlan) await storeFullQuote(db,order.id,fullPlan);
    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }

  try {
    const pref = await mercadoPago().checkout({
      id: order.id, priceCents: order.price_cents, title: full ? 'Placa Car - Histórico do Veículo' : technical ? 'Placa Car - Relatório Técnico' : commercialV1 ? 'Placa Car - Consulta Completa' : 'Placa Car - ' + input.product, guestExpiresAt: order.guest_checkout_expires_at,
    });
    if (!pref || typeof pref !== 'object' || !('id' in pref) || typeof pref.id !== 'string' || !pref.id) {
      throw Error('INVALID_PREFERENCE');
    }
    const url = preferenceUrl(pref, 'production');
    const saved = await database().query(
      "UPDATE orders SET checkout_state='created',checkout_preference_id=$2,checkout_url=$3 WHERE id=$1 AND checkout_state='creating' AND status='pending'",
      [order.id, pref.id, url],
    );
    if (!saved.rowCount) throw Error('ORDER_CHANGED');
    void trackServerCommerceEvent('checkout_started', { plan: commercialV1 ? 'full' : input.product, ...input.attribution }, order.id, input.analyticsId);
    return { id: order.id, url, priceCents: order.price_cents };
  } catch (error) {
    await recordCheckoutOutcome('provider_failed');
    await database().query("UPDATE orders SET checkout_state='uncertain' WHERE id=$1 AND checkout_state='creating'", [order.id]);
    throw error;
  }
}
