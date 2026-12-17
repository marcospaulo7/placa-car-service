import {orderStatusAfterReversal} from '../domain/order-reversal';
import {database} from '../../shared/db';
export async function reconcileReversal(payment:{id:string;external_reference:string;status:string;currency_id:string;transaction_amount:number}){
 if(!['refunded','charged_back'].includes(payment.status))return false;
 const cents=Math.round(payment.transaction_amount*100);
 if(payment.currency_id!=='BRL'||!Number.isSafeInteger(cents)||cents<=0||Math.abs(payment.transaction_amount*100-cents)>0.000001)return false;
 const db=await database().connect();
 try{
 await db.query('BEGIN');
 const order=await db.query('SELECT id,price_cents,status FROM orders WHERE id=$1 FOR UPDATE',[payment.external_reference]);
 if(!order.rowCount||order.rows[0].price_cents!==cents){await db.query('ROLLBACK');return false;}
 await db.query("INSERT INTO payments(order_id,provider_id,amount_cents,currency,status) VALUES($1,$2,$3,'BRL',$4) ON CONFLICT(provider_id) DO NOTHING",[payment.external_reference,payment.id,cents,payment.status]);
 const saved=await db.query("UPDATE payments SET status=CASE WHEN status='charged_back' THEN status ELSE $3 END,refunded_cents=amount_cents WHERE provider_id=$1 AND order_id=$2 AND amount_cents=$4 RETURNING id",[payment.id,payment.external_reference,payment.status,cents]);
 if(!saved.rowCount){await db.query('ROLLBACK');return false;}
 const {rows:[remaining]}=await db.query<{count:number;full:number}>(
  `SELECT count(*)::int AS count, count(*) FILTER (WHERE refunded_cents=0)::int AS full
   FROM payments WHERE order_id=$1 AND status='approved' AND refunded_cents<amount_cents`,
  [payment.external_reference],
 );
 const nextStatus=orderStatusAfterReversal(order.rows[0].status,remaining);
 if(nextStatus){
 await db.query('UPDATE orders SET status=$2 WHERE id=$1',[payment.external_reference,nextStatus]);
 await db.query("UPDATE jobs SET status='review',lease_until=NULL WHERE order_id=$1 AND status IN ('pending','processing')",[payment.external_reference]);
 }
 await db.query('COMMIT');return true;
 }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
}
