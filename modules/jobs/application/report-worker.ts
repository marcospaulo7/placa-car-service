import {database} from '../../shared/db';
import {claimReportJob} from '../infrastructure/claim';
import {randomBytes,createHash} from 'node:crypto';
import type {HistoryProvider} from '../../vehicles/domain/history-provider';
export async function runReportJob(provider:HistoryProvider,deliver:(email:string,token:string)=>Promise<void>){
 // No scheduler or live provider is configured. Explicit release gate.
 if(process.env.REPORT_WORKER_ENABLED!=='true')return 'disabled';
 const job=await claimReportJob();if(!job)return 'idle';
 try{
 const result=await database().query("SELECT o.id,o.email,o.product_code,o.price_cents,c.plate FROM orders o JOIN consultations c ON c.id=o.consultation_id WHERE o.id=$1 AND o.status='paid'",[job.order_id]);
 const order=result.rows[0];if(!order||!['provenance','complete'].includes(order.product_code))throw Error('INVALID_ORDER');
 const quote=provider.quoteCents(order.product_code);
 const max=Number(process.env.HISTORY_MAX_COST_CENTS);
 if(!Number.isSafeInteger(quote)||quote<=0||!Number.isSafeInteger(max)||max<=0||quote>max||quote>=order.price_cents)throw Error('HISTORY_COST_EXCEEDED');
 const payload=await provider.lookup(order.plate,order.product_code,job.id);
 const token=randomBytes(32).toString('base64url');
 const db=await database().connect();
 try{
 await db.query('BEGIN');
 const paid=await db.query("SELECT id FROM orders WHERE id=$1 AND status='paid' FOR UPDATE",[order.id]);
 if(!paid.rowCount)throw Error('ORDER_CHANGED');
 const lease=await db.query("SELECT id FROM jobs WHERE id=$1 AND status='processing' AND lease_until>now() FOR UPDATE",[job.id]);
 if(!lease.rowCount)throw Error('LEASE_EXPIRED');
 await db.query("INSERT INTO reports(order_id,token_hash,payload,expires_at) VALUES($1,$2,$3,now()+interval '30 days')",[order.id,createHash('sha256').update(token).digest('hex'),JSON.stringify(payload)]);
 await db.query("UPDATE orders SET status='ready' WHERE id=$1",[order.id]);
 await db.query("UPDATE jobs SET status='done',lease_until=NULL WHERE id=$1",[job.id]);
 await db.query("INSERT INTO jobs(order_id,kind,status) VALUES($1,'deliver-report','review') ON CONFLICT DO NOTHING",[order.id]);
 await db.query('COMMIT');
 }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
 // A failed or interrupted delivery remains in review; never repeat the vehicle lookup.
 await deliver(order.email,token);
 await database().query("UPDATE jobs SET status='done' WHERE order_id=$1 AND kind='deliver-report' AND status='review'",[order.id]);
 return 'done';
 }catch{
 await database().query("UPDATE jobs SET status='review',lease_until=NULL WHERE id=$1 AND status='processing'",[job.id]);
 return 'review';
 }
}
