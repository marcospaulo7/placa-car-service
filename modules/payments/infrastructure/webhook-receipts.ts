import { randomUUID } from 'node:crypto';
import { database } from '../../shared/db';

export async function claimPaymentNotification(hash: string) {
  const token = randomUUID();
  const db = database();
  const claimed = await db.query(`
    INSERT INTO payment_webhook_receipts(notification_hash, lease_token, expires_at)
    VALUES ($1, $2, clock_timestamp() + interval '45 seconds')
    ON CONFLICT (notification_hash) DO UPDATE
      SET lease_token = excluded.lease_token, expires_at = excluded.expires_at, response_status = NULL
      WHERE payment_webhook_receipts.expires_at <= clock_timestamp()
    RETURNING lease_token`, [hash, token]);
  if (claimed.rowCount) return { token, responseStatus: null };
  const { rows: [receipt] } = await db.query<{ response_status: number | null }>(
    'SELECT response_status FROM payment_webhook_receipts WHERE notification_hash=$1', [hash],
  );
  return { token: null, responseStatus: receipt?.response_status ?? 503 };
}

export async function finishPaymentNotification(hash: string, token: string, status: number) {
  const db = database();
  if (status === 204) {
    await db.query(`UPDATE payment_webhook_receipts
      SET response_status=$3, expires_at=clock_timestamp()+interval '15 minutes'
      WHERE notification_hash=$1 AND lease_token=$2`, [hash, token, status]);
  } else {
    await db.query('DELETE FROM payment_webhook_receipts WHERE notification_hash=$1 AND lease_token=$2', [hash, token]);
  }
}
