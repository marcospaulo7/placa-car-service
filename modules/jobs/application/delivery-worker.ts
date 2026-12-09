import { database } from '../../shared/db';
import { deliveryToken, tokenHash } from '../../notifications/application/delivery-token';

export async function runDeliveryJob(deliver: (email: string, token: string, key: string, orderId: string) => Promise<void>) {
  const db = database();

  // Keep automatic retries inside one short window for the same provider idempotency key.
  await db.query(
    `UPDATE jobs SET status = 'review', lease_until = NULL
     WHERE kind = 'deliver-report' AND status = 'pending' AND attempts > 0
       AND (delivery_started_at IS NULL OR delivery_started_at <= now() - interval '1 hour')`,
  );
  const claim = await db.query(
    `WITH next AS (
       SELECT j.id FROM jobs j JOIN orders o ON o.id = j.order_id JOIN reports r ON r.order_id = o.id
       WHERE j.kind = 'deliver-report' AND j.status = 'pending' AND j.available_at <= now()
         AND j.attempts < 4 AND j.delivery_nonce IS NOT NULL
         AND (j.attempts = 0 OR j.delivery_started_at > now() - interval '1 hour')
         AND o.status = 'ready' AND r.expires_at > now()
       ORDER BY j.available_at FOR UPDATE OF j SKIP LOCKED LIMIT 1
     )
     UPDATE jobs j SET status = 'processing', attempts = j.attempts + 1,
       lease_until = now() + interval '2 minutes', delivery_started_at = COALESCE(j.delivery_started_at, now())
     FROM next WHERE j.id = next.id RETURNING j.*`,
  );
  const job = claim.rows[0];
  if (!job) return 'idle';
  const claimKey = [job.id, job.delivery_generation, job.attempts];

  try {
    const token = deliveryToken(job.order_id, job.delivery_nonce);
    const recipient = await db.query(
      `SELECT o.email
       FROM jobs j JOIN orders o ON o.id = j.order_id JOIN reports r ON r.order_id = o.id
       WHERE j.id = $1 AND j.delivery_generation = $2 AND j.attempts = $3
         AND j.status = 'processing' AND j.lease_until > now()
         AND j.delivery_started_at > now() - interval '1 hour'
         AND o.status = 'ready' AND r.expires_at > now()
         AND (r.token_hash = $4 OR r.recovery_token_hash = $4)`,
      [...claimKey, tokenHash(token)],
    );
    if (!recipient.rowCount) {
      await db.query(
        `UPDATE jobs SET status = 'review', lease_until = NULL
         WHERE id = $1 AND delivery_generation = $2 AND attempts = $3 AND status = 'processing'`,
        claimKey,
      );
      return 'review';
    }

    await deliver(recipient.rows[0].email, token, `${job.id}:${job.delivery_generation}`, job.order_id);
    const completed = await db.query(
      `UPDATE jobs SET status = 'done', lease_until = NULL
       WHERE id = $1 AND delivery_generation = $2 AND attempts = $3 AND status = 'processing'`,
      claimKey,
    );
    return completed.rowCount ? 'done' : 'review';
  } catch {
    const updated = await db.query(
      `UPDATE jobs
       SET status = CASE WHEN attempts >= 4 OR delivery_started_at <= now() - interval '1 hour'
                         THEN 'review' ELSE 'pending' END,
           available_at = now() + interval '5 minutes' * attempts, lease_until = NULL
       WHERE id = $1 AND delivery_generation = $2 AND attempts = $3 AND status = 'processing'
       RETURNING status`,
      claimKey,
    );
    return updated.rows[0]?.status === 'pending' ? 'retry' : 'review';
  }
}
