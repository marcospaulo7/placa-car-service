import { randomBytes } from 'node:crypto';
import { reserveGuestCapacity } from './guest-capacity';
import { database } from '../../shared/db';
import { requestDigest, subjectDigest } from '../../shared/request-guards';
import { mercadoPago } from '../../payments/infrastructure/mercado-pago';
import { checkoutUrl, preferenceUrl } from '../../payments/domain/checkout-url';
import { vehicleLookupConfiguration } from '../../consultations/application/lookup-release';
import { historyConfiguration, positiveCents } from '../../vehicles/application/history-config';

export const guestProducts = ['basic', 'provenance', 'complete'] as const;
type Product = typeof guestProducts[number];
type Input = {
  plate: string; product: Product; key: string; owner: string; browserOwner: string; verifiedEmail?: string;
  offer?: { kind: 'new' | 'upgrade'; orderId: string };
};

export function guestProviderCost(product: Product) {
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

export async function guestCheckout(input: Input) {
  const cost = guestProviderCost(input.product);
  if (cost === undefined) throw Error('OFFER_UNAVAILABLE');
  const key = requestDigest('guest:' + input.owner + ':' + input.key);
  const fingerprint = requestDigest(JSON.stringify(input.verifiedEmail
    ? [input.plate, input.product, input.offer, input.verifiedEmail]
    : [input.plate, input.product, input.offer]));
  const code = input.verifiedEmail ? undefined : Buffer.from(subjectDigest('guest-access:' + key, process.env.REQUEST_GUARD_SECRET ?? ''), 'hex').toString('base64url');
  const accessHash = requestDigest(code ?? randomBytes(32).toString('base64url'));
  const db = await database().connect();
  let order: { id: string; price_cents: number; checkout_state: string; checkout_url: string; checkout_request_hash: string; status: string; guest_checkout_expires_at: Date; payment_open: boolean };
  try {
    await db.query('BEGIN');
    await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [key]);
    const existing = await db.query<typeof order>(
      'SELECT id,price_cents,checkout_state,checkout_url,checkout_request_hash,status,guest_checkout_expires_at,(guest_checkout_expires_at > now()) AS payment_open FROM orders WHERE checkout_key_hash=$1 AND created_at > now()-interval \'30 days\' FOR UPDATE',
      [key],
    );
    if (existing.rows.length) {
      order = existing.rows[0];
      if (order.checkout_request_hash !== fingerprint) throw Error('ORDER_CONFLICT');
      if (order.checkout_state === 'created' && order.status === 'pending' && order.payment_open) {
        await db.query('COMMIT');
        return { id: order.id, url: checkoutUrl(order.checkout_url, 'production'), code, priceCents: order.price_cents };
      }
      throw Error('ORDER_UNAVAILABLE');
    }
    const { rows: [product] } = await db.query<{ price_cents: number }>(
      'SELECT price_cents FROM products WHERE code=$1 AND active FOR SHARE', [input.product],
    );
    if (!product) throw Error('OFFER_UNAVAILABLE');
    let priceCents = product.price_cents;
    let upgradeFrom: string | null = null;
    if (input.offer) {
      const { rows: [source] } = await db.query<{ id: string; plate: string; product_code: string; price_cents: number }>(
        `SELECT o.id,c.plate,o.product_code,o.price_cents
         FROM orders o JOIN consultations c ON c.id=o.consultation_id
         JOIN reports r ON r.order_id=o.id AND r.expires_at > now()
         WHERE o.id=$1 AND o.guest_access_hash IS NOT NULL
           AND ((o.guest_email_access AND o.email=$2) OR (NOT o.guest_email_access AND o.owner_hash=$3))
           AND o.status='ready' AND o.created_at > now()-interval '30 days'
           AND EXISTS(SELECT 1 FROM payments p WHERE p.order_id=o.id AND p.status='approved'
             AND p.amount_cents=o.price_cents AND p.refunded_cents=0)
         FOR UPDATE OF o`, [input.offer.orderId, input.verifiedEmail ?? null, input.browserOwner],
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
    if (priceCents <= cost) throw Error('OFFER_UNAVAILABLE');
    await reserveGuestCapacity(db, cost);
    const { rows: [consultation] } = await db.query<{id: string}>(
      "INSERT INTO consultations(plate,status,owner_hash) VALUES($1,'pending',$2) RETURNING id", [input.plate, input.owner],
    );
    const created = await db.query<typeof order>(
      `INSERT INTO orders(consultation_id,product_code,price_cents,status,owner_hash,checkout_key_hash,
        checkout_request_hash,checkout_mode,checkout_state,guest_access_hash,upgrade_from,guest_provider_cost_cents,guest_checkout_expires_at,email,guest_email_access)
       VALUES($1,$2,$3,'pending',$4,$5,$6,'production','creating',$7,$8,$9,now()+interval '30 minutes',$10,$11)
       RETURNING id,price_cents,guest_checkout_expires_at`,
      [consultation.id, input.product, priceCents, input.owner, key, fingerprint, accessHash, upgradeFrom, cost, input.verifiedEmail ?? null, Boolean(input.verifiedEmail)],
    );
    order = created.rows[0];
    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }

  try {
    const pref = await mercadoPago().checkout({
      id: order.id, priceCents: order.price_cents, title: 'Placa Car - ' + input.product, guestExpiresAt: order.guest_checkout_expires_at,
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
    return { id: order.id, url, code, priceCents: order.price_cents };
  } catch (error) {
    await database().query("UPDATE orders SET checkout_state='uncertain' WHERE id=$1 AND checkout_state='creating'", [order.id]);
    throw error;
  }
}
