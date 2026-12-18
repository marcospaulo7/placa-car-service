import { checkoutAttribution } from '../../../../modules/observability/analytics-schema';
import { readSmallJson } from '../../../../modules/shared/request-body';
import { availableFullOffer, fullCheckoutConfigured } from '../../../../modules/orders/application/full-checkout';
import { availableTechnicalOffer, technicalCheckoutConfigured } from '../../../../modules/orders/application/technical-checkout';
import { reportAnalyticsSubject } from '../../../../modules/observability/analytics-consent';
import { trackServerCommerceEvent } from '../../../../modules/observability/posthog';
import { commercialReportChassisApproved } from '../../../../modules/vehicles/application/commercial-report-config';
import { visibleCommercialReport } from '../../../../modules/vehicles/domain/commercial-report';
import { resolveEmailSession } from '../../../../modules/auth/email-session';
import { z } from 'zod';
import { database } from '../../../../modules/shared/db';
import { allowRequest, subjectDigest } from '../../../../modules/shared/request-guards';
import { guestOrdersEnabled, guestWorkerHealthy } from '../../../../modules/orders/application/guest-config';
import { guestCheckout, guestProducts, guestPurchaseOptions } from '../../../../modules/orders/application/guest-checkout';
import { recordCheckoutOutcome } from '../../../../modules/observability/preview-events';
import { verifyPreviewReceipt } from '../../../../modules/observability/preview-attribution';
import { checkoutUrl } from '../../../../modules/payments/domain/checkout-url';
import { normalizePlate } from '../../../../modules/vehicles/domain/plate';

const code = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('history') }).strict(),
  z.object({ action: z.literal('view'), orderId: z.string().uuid() }).strict(),
  z.object({
    action: z.literal('checkout'), plate: z.string().max(12), product: z.enum([...guestProducts, 'technical', 'full']),
    key: z.string().uuid(), expectedPriceCents: z.number().int().positive().max(2147483647).optional(), attribution: z.unknown().optional(), previewReceipt: z.string().max(1024).optional(), offer: z.object({ kind: z.enum(['new', 'upgrade']), orderId: z.string().uuid() }).strict().optional(),
  }).strict(),
]);

const headers = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' };
const respond = (data: unknown, status = 200, retryAfter = 60) => Response.json(data, {
  status, headers: status === 429 ? { ...headers, 'Retry-After': String(retryAfter) } : headers,
});

export async function GET() {
  const checkoutEnabled = process.env.GUEST_ORDERS_ENABLED === 'true';
  try {
    const { commercialV1, commercialV2, emailAuth, vehiclePreview, costs, checkoutConfigured, coverage } = guestPurchaseOptions();
    const flags = { paidMode: checkoutEnabled || commercialV1 || commercialV2, commercialV1, commercialV2, emailAccess: true, emailAuth, vehiclePreview };
    if (commercialV2) {
      const [technical,full] = await Promise.all([availableTechnicalOffer(),availableFullOffer()]);
      return respond({ ...flags, products: [technical,full].filter(Boolean), workerReady: Boolean(technical || full),
        checkoutConfigured: technicalCheckoutConfigured() || fullCheckoutConfigured() });
    }
    const workerReady = checkoutEnabled && checkoutConfigured && await guestWorkerHealthy();
    if (!workerReady || !emailAuth) return respond({ products: [], ...flags, workerReady, checkoutConfigured });
    const { rows } = await database().query<{ code: typeof guestProducts[number]; price_cents: number }>(
      'SELECT code,price_cents FROM products WHERE active AND code=ANY($1::text[]) ORDER BY price_cents',
      [Object.keys(costs)],
    );
    return respond({ ...flags, products: rows.flatMap(({ code, price_cents }) => {
      const cost = costs[code];
      return cost !== undefined && price_cents > cost
        ? [{ code, priceCents: price_cents, ...(commercialV1 ? { coverage } : {}) }] : [];
    }) });
  } catch {
    return respond({ code: 'UNAVAILABLE' }, 503);
  }
}

export async function POST(request: Request) {
  const session = code.safeParse(request.headers.get('x-placa-session'));
  if (!session.success) return respond({ code: 'UNAUTHORIZED' }, 401);
  const input = schema.safeParse(await readSmallJson(request));
  if (!input.success) return respond({ code: 'INVALID_REQUEST' }, 400);
  const data = input.data;
  try {
    const secret = process.env.REQUEST_GUARD_SECRET ?? '';
    const owner = subjectDigest(session.data, secret);
    const authToken = request.headers.get('x-placa-email-session');
    const verified = authToken ? await resolveEmailSession(authToken) : null;
    if (!verified) return respond({ code: 'EMAIL_AUTH_REQUIRED' }, 401);
    if (!await allowRequest('guest-' + data.action, owner, data.action === 'view' ? 20 : 5, data.action === 'checkout' ? 900 : 60)) {
      if (data.action === 'checkout') await recordCheckoutOutcome('rate_limited');
      return respond({ code: 'LIMITED' }, 429, data.action === 'checkout' ? 900 : 60);
    }
    if (data.action === 'checkout') {
      const options = guestPurchaseOptions();
      const commercial = data.product === 'technical' || data.product === 'full';
      const enabled = data.product === 'technical' ? technicalCheckoutConfigured() : data.product === 'full' ? fullCheckoutConfigured()
        : guestOrdersEnabled() && options.checkoutConfigured && options.costs[data.product] !== undefined;
      if (!enabled || !await guestWorkerHealthy()) return respond({ code: 'CHECKOUT_DISABLED' }, 503);
      if (commercial && data.expectedPriceCents === undefined) return respond({ code: 'PRICE_CHANGED' }, 409);

      let plate;
      try { plate = normalizePlate(data.plate); }
      catch { return respond({ code: 'INVALID_PLATE' }, 400); }
      const email = verified.email;
      const purchaseOwner = subjectDigest('guest-email:' + email, secret);
      if (!await allowRequest('guest-checkout-global', subjectDigest('guest-checkout', secret), 30) ||
          (email && !await allowRequest('guest-checkout-email', purchaseOwner, 5, 900))) {
        await recordCheckoutOutcome('rate_limited');
        return respond({ code: 'LIMITED' }, 429, data.action === 'checkout' ? 900 : 60);
      }
      const previewReceipt = (options.commercialV1 || commercial) && data.previewReceipt
        ? verifyPreviewReceipt(data.previewReceipt, plate, session.data) : undefined;
      return respond(await guestCheckout({
        plate, product: data.product, key: data.key, offer: data.offer,
        owner: purchaseOwner, verifiedEmail: email, previewReceipt, expectedPriceCents: data.expectedPriceCents,
        attribution: checkoutAttribution(data.attribution),
        analyticsId: await reportAnalyticsSubject(request.headers.get('x-placa-analytics-session')),
      }));
    }
    if (data.action === 'history') {
      const { rows } = await database().query(
        `SELECT o.id,o.product_code AS product,o.status,c.plate,o.created_at AS "createdAt",j.status AS generation,
           o.guest_email_access AS "emailAccess", o.guest_commercial_report AS "commercialV1"
         FROM orders o JOIN consultations c ON c.id=o.consultation_id
         LEFT JOIN jobs j ON j.order_id=o.id AND j.kind='generate-report'
         WHERE o.guest_access_hash IS NOT NULL
           AND o.guest_email_access AND o.email=$1
           AND o.created_at > now()-interval '30 days'
         ORDER BY o.created_at DESC LIMIT 100`, [verified.email],
      );
      return respond({ orders: rows });
    }
    const { rows: [row] } = await database().query(
      `SELECT o.id,o.product_code AS product,o.status,c.plate,o.created_at AS "createdAt",
        (o.created_at + interval '30 days') AS "expiresAt",o.price_cents AS "priceCents",
        j.status AS generation, o.guest_email_access AS "emailAccess", o.guest_commercial_report AS "commercialV1",
        EXISTS(SELECT 1 FROM orders u WHERE u.upgrade_from=o.id) AS "upgraded",
        EXISTS(SELECT 1 FROM payments p WHERE p.order_id=o.id AND p.status='approved'
          AND p.amount_cents=o.price_cents AND p.refunded_cents=0) AS "hasPayment", CASE WHEN o.status='pending' AND o.checkout_state='created' AND o.guest_checkout_expires_at > now() THEN o.checkout_url END AS checkout_url, CASE WHEN o.status='ready' THEN r.payload END AS report
       FROM orders o JOIN consultations c ON c.id=o.consultation_id
       LEFT JOIN reports r ON r.order_id=o.id AND r.expires_at > now()
       LEFT JOIN jobs j ON j.order_id=o.id AND j.kind='generate-report'
       WHERE o.guest_access_hash IS NOT NULL AND o.created_at > now()-interval '30 days' AND
         o.id=$1 AND o.guest_email_access AND o.email=$2`,
      [data.orderId, verified.email],
    );
    if (!row) {
      trackServerCommerceEvent('authorization_denied', { endpoint: 'report', reason: 'not_allowed' });
      return respond({ code: 'NOT_FOUND' }, 404);
    }
    const { checkout_url, upgraded, hasPayment, report: storedReport, ...order } = row;
    const report = order.commercialV1 && storedReport
      ? visibleCommercialReport(storedReport, commercialReportChassisApproved())
      : storedReport;
    if (report) {
      const subject = await reportAnalyticsSubject(request.headers.get('x-placa-analytics-session'));
      void trackServerCommerceEvent('report_viewed', { plan: order.commercialV1 ? 'full' : order.product }, undefined, subject);
    }
    const checkoutLink = checkout_url && guestOrdersEnabled() ? checkoutUrl(checkout_url, 'production') : undefined;
    const { costs, checkoutConfigured, emailAuth } = guestPurchaseOptions();
    const eligible = Boolean(report) && hasPayment && checkoutConfigured &&
      guestOrdersEnabled() && emailAuth;
    const { rows: offers } = eligible && await guestWorkerHealthy()
      ? await database().query<{ code: typeof guestProducts[number]; price_cents: number }>(
        'SELECT code,price_cents FROM products WHERE active AND code=ANY($1::text[])', [Object.keys(costs)],
      )
      : { rows: [] };
    const canBuyAgain = offers.some(plan =>
      Math.round(plan.price_cents * 88 / 100) > (costs[plan.code] ?? Infinity),
    );
    const canUpgrade = order.product === 'basic' && !upgraded && offers.some(plan =>
      plan.code === 'provenance' && plan.price_cents - order.priceCents > (costs.provenance ?? Infinity),
    );
    return respond({ ...order, report, checkoutLink, canBuyAgain, canUpgrade });
  } catch (error) {
    if (error instanceof Error && error.message === 'OFFER_UNAVAILABLE') return respond({ code: 'CHECKOUT_DISABLED' }, 503);
    if (error instanceof Error && error.message === 'PRICE_CHANGED') return respond({ code: 'PRICE_CHANGED' }, 409);
    if (error instanceof Error && error.message === 'PREVIEW_REQUIRED') {
      return respond({ code: 'PREVIEW_REQUIRED' }, 400);
    }
    if (error instanceof Error && error.message === 'GUEST_CAPACITY_UNAVAILABLE') {
      await recordCheckoutOutcome('capacity_limited');
      return respond({ code: 'GUEST_CAPACITY_UNAVAILABLE' }, 503);
    }
    return respond({ code: 'UNAVAILABLE' }, 503);
  }
}
