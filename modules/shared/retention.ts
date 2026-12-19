import {purgeExpiredSlidingWindows} from './sliding-rate-limit';
import {purgeExpiredCommercialComponentResults} from '../jobs/infrastructure/commercial-report-components';
import {database} from './db';
export async function purgeExpiredData(){
 const db=await database().connect();
 try{
 await db.query('BEGIN');
 await purgeExpiredCommercialComponentResults(db);
 // Keep financial records and cumulative budget counters intact.
 const expired = await db.query<{ report_id: string; order_id: string }>(`
 SELECT r.id AS report_id, o.id AS order_id
 FROM orders o JOIN reports r ON r.order_id = o.id
 WHERE r.expires_at <= now()
 ORDER BY r.expires_at, r.id LIMIT 100 FOR UPDATE OF o SKIP LOCKED`);
 if (expired.rows.length) {
   await db.query(`UPDATE jobs SET status = 'review', delivery_nonce = NULL, lease_until = NULL
     WHERE order_id = ANY($1::uuid[]) AND kind = 'deliver-report'`,
     [expired.rows.map(row => row.order_id)]);
   await db.query('DELETE FROM reports WHERE id = ANY($1::uuid[])',
     [expired.rows.map(row => row.report_id)]);
 }
 await db.query("DELETE FROM request_rate_windows WHERE window_start<now()-interval '24 hours'");
 await purgeExpiredSlidingWindows(db);
 await db.query(`DELETE FROM payment_webhook_receipts WHERE notification_hash IN (
   SELECT notification_hash FROM payment_webhook_receipts WHERE expires_at<now()
   ORDER BY expires_at LIMIT 500 FOR UPDATE SKIP LOCKED)`);
 // Retain idempotency keys and accounting rows; remove unnecessary raw lookup data only for consultations without orders.
 await db.query(`UPDATE consultations SET result=NULL,owner_hash=NULL,plate='REDACTED',status='failed'
 WHERE id IN (SELECT c.id FROM consultations c WHERE c.created_at<now()-interval '30 days'
 AND c.plate<>'REDACTED' AND NOT EXISTS(SELECT 1 FROM orders o WHERE o.consultation_id=c.id)
 ORDER BY c.created_at LIMIT 100 FOR UPDATE OF c SKIP LOCKED)`);
 await db.query('COMMIT');
 }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
}
