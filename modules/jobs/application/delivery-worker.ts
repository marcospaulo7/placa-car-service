import {database} from '../../shared/db';
import {deliveryToken,tokenHash} from '../../notifications/application/delivery-token';
export async function runDeliveryJob(deliver:(email:string,token:string,key?:string)=>Promise<void>){
 const db=database();
 const claim=await db.query(`WITH next AS (
 SELECT j.id FROM jobs j JOIN orders o ON o.id=j.order_id JOIN reports r ON r.order_id=o.id
 WHERE j.kind='deliver-report' AND j.status='pending' AND j.available_at<=now() AND j.attempts<4
 AND j.delivery_nonce IS NOT NULL AND o.status='ready' AND r.expires_at>now()
 ORDER BY j.available_at FOR UPDATE OF j SKIP LOCKED LIMIT 1)
 UPDATE jobs j SET status='processing',attempts=j.attempts+1,lease_until=now()+interval '2 minutes'
 FROM next WHERE j.id=next.id RETURNING j.*`);
 const job=claim.rows[0];if(!job)return 'idle';
 try{
 const token=deliveryToken(job.order_id,job.delivery_nonce);
 const result=await db.query(`SELECT o.email FROM orders o JOIN reports r ON r.order_id=o.id
 WHERE o.id=$1 AND o.status='ready' AND r.expires_at>now() AND r.token_hash=$2`,[job.order_id,tokenHash(token)]);
 if(!result.rowCount)throw Error('DELIVERY_NO_LONGER_VALID');
 await deliver(result.rows[0].email,token,job.id+':'+job.delivery_generation);
 await db.query("UPDATE jobs SET status='done',lease_until=NULL WHERE id=$1 AND delivery_generation=$2 AND attempts=$3 AND status='processing'",[job.id,job.delivery_generation,job.attempts]);return 'done';
 }catch{
 await db.query("UPDATE jobs SET status=CASE WHEN attempts>=4 THEN 'review' ELSE 'pending' END,available_at=now()+interval '5 minutes'*attempts,lease_until=NULL WHERE id=$1 AND delivery_generation=$2 AND attempts=$3 AND status='processing'",[job.id,job.delivery_generation,job.attempts]);return 'retry';
 }
}
