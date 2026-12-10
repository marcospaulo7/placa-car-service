import { database } from '../../shared/db';
import { claimReportJob } from '../infrastructure/claim';
import { deliveryNonce, deliveryToken, tokenHash } from '../../notifications/application/delivery-token';
import type { HistoryProvider } from '../../vehicles/domain/history-provider';

type ClaimedJob = NonNullable<Awaited<ReturnType<typeof claimReportJob>>>;

async function reserveHistoryCharge(job: ClaimedJob, provider: HistoryProvider) {
  const db = await database().connect();
  try {
    await db.query('BEGIN');
    // Serialize with payment reconciliation before checking eligibility.
    const orders = await db.query(
      `SELECT o.id, o.product_code, o.price_cents, o.includes_recall, c.plate
       FROM orders o JOIN consultations c ON c.id = o.consultation_id
       WHERE o.id = $1 AND o.status = 'paid' AND o.checkout_mode = $2 FOR UPDATE OF o`,
      [job.order_id, process.env.MP_CHECKOUT_MODE],
    );
    const order = orders.rows[0];
    if (!order || (order.product_code !== 'provenance' && order.product_code !== 'complete')) {
      throw Error('INVALID_ORDER');
    }
    const funding = await db.query(
      `SELECT id FROM payments
       WHERE order_id = $1 AND status = 'approved' AND refunded_cents = 0
         AND amount_cents = $2 AND currency = 'BRL' LIMIT 2`,
      [order.id, order.price_cents],
    );
    if (funding.rowCount !== 1) throw Error('INVALID_FUNDING');

    const quote = provider.quoteCents(order.product_code, { includesRecall: order.includes_recall });
    const max = Number(process.env.HISTORY_MAX_COST_CENTS);
    if (!Number.isSafeInteger(quote) || quote <= 0 ||
        !Number.isSafeInteger(max) || max <= 0 || quote > max || quote >= order.price_cents) {
      throw Error('HISTORY_COST_EXCEEDED');
    }
    const nonce = deliveryNonce();
    const token = deliveryToken(order.id, nonce);
    const lease = await db.query(
      `SELECT id FROM jobs WHERE id = $1 AND attempts = $2 AND status = 'processing'
       AND lease_until > clock_timestamp() FOR UPDATE`,
      [job.id, job.attempts],
    );
    if (!lease.rowCount) throw Error('LEASE_EXPIRED');

    const reservation = await db.query(
      `INSERT INTO history_charge_reservations(job_id, cost_cents)
       VALUES ($1, $2) ON CONFLICT (job_id) DO NOTHING`,
      [job.id, quote],
    );
    if (!reservation.rowCount) throw Error('HISTORY_CHARGE_ALREADY_RESERVED');
    await db.query('COMMIT');
    return { order, nonce, token };
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }
}

export async function runReportJob(provider: HistoryProvider) {
  if (process.env.REPORT_WORKER_ENABLED !== 'true') return 'disabled';
  const job = await claimReportJob();
  if (!job) return 'idle';

  try {
    const { order, nonce, token } = await reserveHistoryCharge(job, provider);
    const payload = await provider.lookup(order.plate, order.product_code, job.id, { includesRecall: order.includes_recall });
    if (![payload.auction, payload.accident, payload.theft, payload.restrictions].some(evidence => evidence?.status === 'found' || evidence?.status === 'not_found')) {
      throw Error('HISTORY_COVERAGE_UNAVAILABLE');
    }
    if (order.product_code === 'complete') {
      const details = payload.vehicleDetails;
      if (!details || details.plate !== order.plate ||
          (!details.fipe.length && !Object.keys(details.technical).length)) {
        throw Error('COMPLETE_DETAILS_UNAVAILABLE');
      }
    }
    if (order.includes_recall && (!payload.recall || payload.recall.status === 'unavailable')) {
      throw Error('RECALL_COVERAGE_UNAVAILABLE');
    }

    const db = await database().connect();
    try {
      await db.query('BEGIN');
      const paid = await db.query(
        "SELECT id FROM orders WHERE id = $1 AND status = 'paid' FOR UPDATE",
        [order.id],
      );
      if (!paid.rowCount) throw Error('ORDER_CHANGED');
      const lease = await db.query(
        `UPDATE jobs SET status = 'done', lease_until = NULL
         WHERE id = $1 AND attempts = $2 AND status = 'processing'
           AND lease_until > clock_timestamp()`,
        [job.id, job.attempts],
      );
      if (!lease.rowCount) throw Error('LEASE_EXPIRED');
      await db.query(
        `INSERT INTO reports(order_id, token_hash, payload, expires_at)
         VALUES ($1, $2, $3, now() + interval '30 days')`,
        [order.id, tokenHash(token), JSON.stringify(payload)],
      );
      await db.query("UPDATE orders SET status = 'ready' WHERE id = $1", [order.id]);
      await db.query(
        `INSERT INTO jobs(order_id, kind, status, delivery_nonce)
         VALUES ($1, 'deliver-report', 'pending', $2)`,
        [order.id, nonce],
      );
      await db.query('COMMIT');
    } catch (error) {
      await db.query('ROLLBACK');
      throw error;
    } finally {
      db.release();
    }
    return 'done';
  } catch {
    await database().query(
      `UPDATE jobs SET status = 'review', lease_until = NULL
       WHERE id = $1 AND attempts = $2 AND status = 'processing'`,
      [job.id, job.attempts],
    );
    return 'review';
  }
}
