import {database} from '../../shared/db';
import {deliveryNonce,deliveryToken,tokenHash} from '../../notifications/application/delivery-token';
export async function recoverReport(orderId:string,email:string){
 const db=await database().connect();
 try{
 await db.query('BEGIN');
 const order=await db.query("SELECT id FROM orders WHERE id=$1 AND lower(email)=lower($2) AND status='ready' FOR UPDATE",[orderId,email]);
 if(!order.rowCount){await db.query('ROLLBACK');return;}
 const report=await db.query("SELECT id FROM reports WHERE order_id=$1 AND expires_at>now() FOR UPDATE",[orderId]);
 if(!report.rowCount){await db.query('ROLLBACK');return;}
 const job=await db.query("SELECT status,available_at FROM jobs WHERE order_id=$1 AND kind='deliver-report' FOR UPDATE",[orderId]);
 if(job.rows[0]&&['pending','processing'].includes(job.rows[0].status)){await db.query('ROLLBACK');return;}
 const nonce=deliveryNonce();
 const token=deliveryToken(orderId,nonce);
 await db.query('UPDATE reports SET token_hash=$2 WHERE order_id=$1',[orderId,tokenHash(token)]);
 await db.query(`INSERT INTO jobs(order_id,kind,status,delivery_nonce,delivery_generation)
 VALUES($1,'deliver-report','pending',$2,1)
 ON CONFLICT(order_id,kind) DO UPDATE SET status='pending',delivery_nonce=excluded.delivery_nonce,
 delivery_generation=jobs.delivery_generation+1,attempts=0,available_at=now(),lease_until=NULL`,[orderId,nonce]);
 await db.query('COMMIT');
 }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
}
