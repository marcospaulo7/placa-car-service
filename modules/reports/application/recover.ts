import { database } from '../../shared/db';
import { deliveryNonce, deliveryToken, tokenHash } from '../../notifications/application/delivery-token';

export async function recoverReport(orderId: string, email: string) {
  const db = await database().connect();
  try {
    await db.query('BEGIN');
    const order = await db.query(
      "SELECT id FROM orders WHERE id = $1 AND lower(email) = lower($2) AND guest_access_hash IS NULL AND status = 'ready' FOR UPDATE",
      [orderId, email],
    );
    if (!order.rowCount) {
      await db.query('ROLLBACK');
      return;
    }
    const canonicalOrderId: string = order.rows[0].id;
    const reports = await db.query(
      `SELECT token_hash, recovery_token_hash FROM reports
       WHERE order_id = $1 AND expires_at > now() FOR UPDATE`,
      [canonicalOrderId],
    );
    const report = reports.rows[0];
    if (!report) {
      await db.query('ROLLBACK');
      return;
    }
    const jobs = await db.query(
      "SELECT status, delivery_nonce FROM jobs WHERE order_id = $1 AND kind = 'deliver-report' FOR UPDATE",
      [canonicalOrderId],
    );
    const job = jobs.rows[0];
    if (job?.status === 'pending' || job?.status === 'processing') {
      await db.query('ROLLBACK');
      return;
    }

    let nonce: string = job?.delivery_nonce ?? deliveryNonce();
    const derivedHash = tokenHash(deliveryToken(canonicalOrderId, nonce));
    if (derivedHash !== report.token_hash && derivedHash !== report.recovery_token_hash) {
      // Older reports and rotated delivery secrets may lack a usable derivation.
      nonce = deliveryNonce();
      await db.query(
        'UPDATE reports SET recovery_token_hash = $2 WHERE order_id = $1',
        [canonicalOrderId, tokenHash(deliveryToken(canonicalOrderId, nonce))],
      );
    }
    await db.query(
      `INSERT INTO jobs(order_id, kind, status, delivery_nonce, delivery_generation)
       VALUES ($1, 'deliver-report', 'pending', $2, 1)
       ON CONFLICT (order_id, kind) DO UPDATE
       SET status = 'pending', delivery_nonce = excluded.delivery_nonce,
           delivery_generation = jobs.delivery_generation + 1, attempts = 0,
           available_at = now(), lease_until = NULL, delivery_started_at = NULL`,
      [canonicalOrderId, nonce],
    );
    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }
}
