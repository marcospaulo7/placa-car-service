import { emailAuthConfigured, resolveEmailSession } from '../../../../modules/auth/email-session';
import { vehiclePreviewEnabled } from '../../../../modules/consultations/application/vehicle-preview';
import { z } from 'zod';
import { database } from '../../../../modules/shared/db';
import { allowRequest, requestDigest, subjectDigest } from '../../../../modules/shared/request-guards';
import { guestOrdersEnabled, guestWorkerHealthy } from '../../../../modules/orders/application/guest-config';
import { guestCheckout, guestProducts, guestProviderCost } from '../../../../modules/orders/application/guest-checkout';
import { checkoutUrl } from '../../../../modules/payments/domain/checkout-url';
import { normalizePlate } from '../../../../modules/vehicles/domain/plate';

const code = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('history') }),
  z.object({ action: z.literal('view'), orderId: z.string().uuid() }),
  z.object({ action: z.literal('recover'), code }),
  z.object({
    action: z.literal('checkout'), plate: z.string().max(12), product: z.enum(guestProducts),
    key: z.string().uuid(), offer: z.object({ kind: z.enum(['new', 'upgrade']), orderId: z.string().uuid() }).optional(),
  }),
]);

const headers = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' };
const respond = (data: unknown, status = 200) => Response.json(data, { headers, status });

function onSale(product: typeof guestProducts[number]) {
  return product === 'basic' || process.env.GUEST_HISTORY_CHECKOUT_ENABLED === 'true';
}

export async function GET() {
  const paidMode = process.env.GUEST_ORDERS_ENABLED === 'true';
  const emailAccess = process.env.GUEST_EMAIL_CHECKOUT_ENABLED === 'true';
  const emailAuth = emailAuthConfigured();
  const vehiclePreview = vehiclePreviewEnabled();
  const flags = { paidMode, emailAccess, emailAuth, vehiclePreview };
  try {
    const workerReady = await guestWorkerHealthy();
    const checkoutConfigured = guestOrdersEnabled({ ...process.env, GUEST_ORDERS_ENABLED: 'true' }) &&
      guestProviderCost('basic') !== undefined;
    if (!paidMode || !checkoutConfigured || !workerReady || (emailAccess && !emailAuth)) {
      return respond({ products: [], ...flags, workerReady, checkoutConfigured });
    }
    const { rows } = await database().query<{ code: typeof guestProducts[number]; price_cents: number }>(
      'SELECT code,price_cents FROM products WHERE active AND code=ANY($1::text[]) ORDER BY price_cents',
      [guestProducts.filter(onSale)],
    );
    return respond({ ...flags, products: rows.flatMap(({ code, price_cents }) => {
      const cost = guestProviderCost(code);
      return cost !== undefined && price_cents > cost ? [{ code, priceCents: price_cents }] : [];
    }) });
  } catch (error) {
    if (error instanceof Error && error.message === 'GUEST_CAPACITY_UNAVAILABLE') {
      return respond({ code: 'GUEST_CAPACITY_UNAVAILABLE' }, 503);
    }
    return respond({ code: 'UNAVAILABLE' }, 503);
  }
}

export async function POST(request: Request) {
  const session = code.safeParse(request.headers.get('x-placa-session'));
  if (!session.success) return respond({ code: 'UNAUTHORIZED' }, 401);
  const input = schema.safeParse(await request.json().catch(() => null));
  if (!input.success) return respond({ code: 'INVALID_REQUEST' }, 400);
  const data = input.data;
  try {
    const secret = process.env.REQUEST_GUARD_SECRET ?? '';
    const owner = subjectDigest(session.data, secret);
    const authToken = request.headers.get('x-placa-email-session');
    const byCode = data.action === 'recover';
    const verified = !byCode && authToken ? await resolveEmailSession(authToken) : null;
    if (!await allowRequest('guest-' + data.action, owner, data.action === 'view' ? 16 : 5)) {
      return respond({ code: 'LIMITED' }, 429);
    }
    if (data.action === 'checkout') {
      if (!onSale(data.product) || !guestOrdersEnabled() || !await guestWorkerHealthy()) return respond({ code: 'CHECKOUT_DISABLED' }, 503);
      if (!await allowRequest('guest-checkout-global', subjectDigest('guest-checkout', secret), 30)) {
        return respond({ code: 'LIMITED' }, 429);
      }
      const emailAccess = process.env.GUEST_EMAIL_CHECKOUT_ENABLED === 'true';
      if (emailAccess && !emailAuthConfigured()) return respond({ code: 'CHECKOUT_DISABLED' }, 503);
      if (emailAccess && !verified) return respond({ code: 'EMAIL_AUTH_REQUIRED' }, 401);
      const email = emailAccess ? verified?.email : undefined;
      const purchaseOwner = email ? subjectDigest('guest-email:' + email, secret) : owner;
      if (email && !await allowRequest('guest-checkout-email', purchaseOwner, 5)) return respond({ code: 'LIMITED' }, 429);
      let plate;
      try { plate = normalizePlate(data.plate); }
      catch { return respond({ code: 'INVALID_PLATE' }, 400); }
      return respond(await guestCheckout({ ...data, owner: purchaseOwner, browserOwner: owner, verifiedEmail: email, plate }));
    }
    if (data.action === 'history') {
      const { rows } = await database().query(
        `SELECT o.id,o.product_code AS product,o.status,c.plate,o.created_at AS "createdAt",j.status AS generation,
           o.guest_email_access AS "emailAccess"
         FROM orders o JOIN consultations c ON c.id=o.consultation_id
         LEFT JOIN jobs j ON j.order_id=o.id AND j.kind='generate-report'
         WHERE o.guest_access_hash IS NOT NULL
           AND ((o.guest_email_access AND o.email=$2) OR (NOT o.guest_email_access AND o.owner_hash=$1))
           AND o.created_at > now()-interval '30 days'
         ORDER BY o.created_at DESC LIMIT 100`, [owner, verified?.email ?? null],
      );
      return respond({ orders: rows });
    }
    if (data.action === 'recover' &&
        !await allowRequest('guest-recover-global', subjectDigest('guest-recover', secret), 30)) {
      return respond({ code: 'LIMITED' }, 429);
    }
    const { rows: [row] } = await database().query(
      `SELECT o.id,o.product_code AS product,o.status,c.plate,o.created_at AS "createdAt",
        (o.created_at + interval '30 days') AS "expiresAt",o.price_cents AS "priceCents",
        j.status AS generation, o.guest_email_access AS "emailAccess", CASE WHEN o.status='pending' AND o.checkout_state='created' AND o.guest_checkout_expires_at > now() THEN o.checkout_url END AS checkout_url, CASE WHEN o.status='ready' THEN r.payload END AS report
       FROM orders o JOIN consultations c ON c.id=o.consultation_id
       LEFT JOIN reports r ON r.order_id=o.id AND r.expires_at > now()
       LEFT JOIN jobs j ON j.order_id=o.id AND j.kind='generate-report'
       WHERE o.guest_access_hash IS NOT NULL AND o.created_at > now()-interval '30 days' AND
         ${data.action === 'recover'
           ? 'NOT o.guest_email_access AND o.guest_access_hash=$1'
           : 'o.id=$1 AND ((o.guest_email_access AND o.email=$3) OR (NOT o.guest_email_access AND o.owner_hash=$2))'}`,
      data.action === 'recover' ? [requestDigest(data.code)] : [data.orderId, owner, verified?.email ?? null],
    );
    if (!row) return respond({ code: 'NOT_FOUND' }, 404);
    const { checkout_url, ...order } = row;
    const checkoutLink = !byCode && checkout_url && guestOrdersEnabled() ? checkoutUrl(checkout_url, 'production') : undefined;
    const canBuyAgain = !byCode && Boolean(row.report) && guestOrdersEnabled() &&
      (!row.emailAccess || process.env.GUEST_EMAIL_CHECKOUT_ENABLED === 'true');
    return respond({ ...order, checkoutLink, canBuyAgain });
  } catch (error) {
    if (error instanceof Error && error.message === 'GUEST_CAPACITY_UNAVAILABLE') {
      return respond({ code: 'GUEST_CAPACITY_UNAVAILABLE' }, 503);
    }
    return respond({ code: 'UNAVAILABLE' }, 503);
  }
}
