import {database} from '../../shared/db';
export async function reconcileReversal(payment:{id:string;external_reference:string;status:string}){
 if(!['refunded','charged_back'].includes(payment.status))return false;
 const db=await database().connect();
 try{
 await db.query('BEGIN');
 const order=await db.query('SELECT id FROM orders WHERE id=$1 FOR UPDATE',[payment.external_reference]);
 if(!order.rowCount){await db.query('ROLLBACK');return false;}
 const saved=await db.query('UPDATE payments SET status=$3 WHERE provider_id=$1 AND order_id=$2 RETURNING id',[payment.id,payment.external_reference,payment.status]);
 if(!saved.rowCount){await db.query('ROLLBACK');return false;}
 const other=await db.query("SELECT 1 FROM payments WHERE order_id=$1 AND status='approved' LIMIT 1",[payment.external_reference]);
 if(!other.rowCount){
 await db.query("UPDATE orders SET status='refunded' WHERE id=$1",[payment.external_reference]);
 await db.query("UPDATE jobs SET status='review',lease_until=NULL WHERE order_id=$1 AND status IN ('pending','processing')",[payment.external_reference]);
 }
 await db.query('COMMIT');return true;
 }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
}
