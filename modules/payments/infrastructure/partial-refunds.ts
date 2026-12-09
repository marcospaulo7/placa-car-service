import {database} from '../../shared/db';
export async function reconcilePartialRefund(payment:{id:string;external_reference:string;currency_id:string;transaction_amount:number;transaction_amount_refunded:number}){
 const total=Math.round(payment.transaction_amount*100),refund=Math.round(payment.transaction_amount_refunded*100);
 if(payment.currency_id!=='BRL'||!Number.isSafeInteger(total)||!Number.isSafeInteger(refund)||refund<=0||refund>=total||Math.abs(payment.transaction_amount*100-total)>0.000001||Math.abs(payment.transaction_amount_refunded*100-refund)>0.000001)return false;
 const db=await database().connect();
 try{
 await db.query('BEGIN');
 const order=await db.query('SELECT id,price_cents FROM orders WHERE id=$1 FOR UPDATE',[payment.external_reference]);
 if(!order.rowCount||order.rows[0].price_cents!==total){await db.query('ROLLBACK');return false;}
 // A first notification may already contain a refund. Record it without releasing a report.
 await db.query("INSERT INTO payments(order_id,provider_id,amount_cents,currency,status,refunded_cents) VALUES($1,$2,$3,'BRL','approved',$4) ON CONFLICT(provider_id) DO NOTHING",[payment.external_reference,payment.id,total,refund]);
 const saved=await db.query("UPDATE payments SET refunded_cents=CASE WHEN status='approved' THEN GREATEST(refunded_cents,$3) ELSE refunded_cents END WHERE provider_id=$1 AND order_id=$2 AND amount_cents=$4 RETURNING status",[payment.id,payment.external_reference,refund,total]);
 if(!saved.rowCount){await db.query('ROLLBACK');return false;}
 if(saved.rows[0].status!=='approved'){await db.query('COMMIT');return true;}
 await db.query("INSERT INTO payment_review(provider_id,order_id,reason) VALUES($1,$2,'partial_refund') ON CONFLICT DO NOTHING",[payment.id,payment.external_reference]);
 await db.query("UPDATE orders SET status='failed' WHERE id=$1 AND status<>'refunded'",[payment.external_reference]);
 await db.query("UPDATE jobs SET status='review',lease_until=NULL WHERE order_id=$1 AND status IN ('pending','processing')",[payment.external_reference]);
 await db.query('COMMIT');return true;
 }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
}
