import {database} from '../../shared/db';
import {claimReportJob} from '../infrastructure/claim';
import {deliveryNonce,deliveryToken,tokenHash} from '../../notifications/application/delivery-token';
import type {HistoryProvider} from '../../vehicles/domain/history-provider';
export async function runReportJob(provider:HistoryProvider){
 // No scheduler or live provider is configured. Explicit release gate.
 if(process.env.REPORT_WORKER_ENABLED!=='true')return 'disabled';
 const job=await claimReportJob();if(!job)return 'idle';
 try{
 const result=await database().query("SELECT o.id,o.email,o.product_code,o.price_cents,c.plate FROM orders o JOIN consultations c ON c.id=o.consultation_id WHERE o.id=$1 AND o.status='paid' AND EXISTS (SELECT 1 FROM payments p WHERE p.order_id=o.id AND p.status='approved' AND p.refunded_cents=0)",[job.order_id]);
 const order=result.rows[0];if(!order||!['provenance','complete'].includes(order.product_code))throw Error('INVALID_ORDER');
 const quote=provider.quoteCents(order.product_code);
 const max=Number(process.env.HISTORY_MAX_COST_CENTS);
 if(!Number.isSafeInteger(quote)||quote<=0||!Number.isSafeInteger(max)||max<=0||quote>max||quote>=order.price_cents)throw Error('HISTORY_COST_EXCEEDED');
 const nonce=deliveryNonce();
 const token=deliveryToken(order.id,nonce);
 const payload=await provider.lookup(order.plate,order.product_code,job.id);
 
 const db=await database().connect();
 try{
 await db.query('BEGIN');
 const paid=await db.query("SELECT id FROM orders WHERE id=$1 AND status='paid' FOR UPDATE",[order.id]);
 if(!paid.rowCount)throw Error('ORDER_CHANGED');
 const lease=await db.query("SELECT id FROM jobs WHERE id=$1 AND status='processing' AND lease_until>now() FOR UPDATE",[job.id]);
 if(!lease.rowCount)throw Error('LEASE_EXPIRED');
 await db.query("INSERT INTO reports(order_id,token_hash,payload,expires_at) VALUES($1,$2,$3,now()+interval '30 days')",[order.id,tokenHash(token),JSON.stringify(payload)]);
 await db.query("UPDATE orders SET status='ready' WHERE id=$1",[order.id]);
 await db.query("UPDATE jobs SET status='done',lease_until=NULL WHERE id=$1",[job.id]);
 await db.query("INSERT INTO jobs(order_id,kind,status,delivery_nonce) VALUES($1,'deliver-report','pending',$2) ON CONFLICT DO NOTHING",[order.id,nonce]);
 await db.query('COMMIT');
 }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
 return 'done';
 }catch{
 await database().query("UPDATE jobs SET status='review',lease_until=NULL WHERE id=$1 AND status='processing'",[job.id]);
 return 'review';
 }
}
