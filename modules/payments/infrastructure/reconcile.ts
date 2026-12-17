import { trackServerCommerceEvent } from '../../observability/posthog';
import {database} from '../../shared/db';
export async function reconcileApprovedPayment(payment:{id:string;external_reference:string;status:string;currency_id:string;transaction_amount:number}){
 if(payment.status!=='approved'||payment.currency_id!=='BRL')return false;
 const cents=Math.round(payment.transaction_amount*100);
 if(!Number.isSafeInteger(cents)||cents<=0||Math.abs(payment.transaction_amount*100-cents)>0.000001)return false;
 const db=await database().connect();
 try{
 await db.query('BEGIN');
 const result=await db.query('SELECT id,price_cents,status,guest_analytics_id,guest_cta_attribution,guest_commercial_report,product_code FROM orders WHERE id=$1 FOR UPDATE',[payment.external_reference]);
 const order=result.rows[0];
 if(!order||order.price_cents!==cents){await db.query('ROLLBACK');return false;}
 await db.query("INSERT INTO payments(order_id,provider_id,amount_cents,currency,status) VALUES($1,$2,$3,'BRL','approved') ON CONFLICT(provider_id) DO NOTHING",[order.id,payment.id,cents]);
 const saved=await db.query('SELECT order_id,amount_cents,status,refunded_cents FROM payments WHERE provider_id=$1',[payment.id]);
 if(saved.rows[0]?.order_id!==order.id||saved.rows[0]?.amount_cents!==cents){await db.query('ROLLBACK');return false;}
 if(saved.rows[0].status!=='approved'||saved.rows[0].refunded_cents!==0){await db.query('COMMIT');return true;}
 const previous=await db.query("SELECT provider_id FROM payments WHERE order_id=$1 AND provider_id<>$2 AND status='approved'",[order.id,payment.id]);
 if(previous.rowCount){
 await db.query("INSERT INTO payment_review(provider_id,order_id,reason) VALUES($1,$2,'duplicate_approved') ON CONFLICT DO NOTHING",[payment.id,order.id]);
 await db.query("UPDATE orders SET status='failed' WHERE id=$1 AND status<>'refunded'",[order.id]);
 await db.query("UPDATE jobs SET status='review',lease_until=NULL WHERE order_id=$1 AND status IN ('pending','processing')",[order.id]);
 await db.query('COMMIT');return true;
 }
 if(order.status==='pending'){
 await db.query("UPDATE orders SET status='paid' WHERE id=$1",[order.id]);
 await db.query("INSERT INTO jobs(order_id,kind) VALUES($1,'generate-report') ON CONFLICT DO NOTHING",[order.id]);
 }else if(order.status==='failed'||order.status==='refunded'){
 await db.query("INSERT INTO payment_review(provider_id,order_id,reason) VALUES($1,$2,'approval_after_hold') ON CONFLICT DO NOTHING",[payment.id,order.id]);
 }
 await db.query('COMMIT');
 if (order.status === 'pending') void trackServerCommerceEvent('payment_approved', {
   ...order.guest_cta_attribution,
   plan: order.guest_commercial_report ? 'full' : order.product_code, revenueCents: cents,
 }, order.id, order.guest_analytics_id);
 return true;
 }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
}
