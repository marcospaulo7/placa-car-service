import {database} from '../../shared/db';
import {requestDigest} from '../../shared/request-guards';
import {mercadoPago} from '../../payments/infrastructure/mercado-pago';
function checkoutUrl(value:unknown){
 if(typeof value!=='string')throw Error('INVALID_PREFERENCE');
 const url=new URL(value);
 if(url.protocol!=='https:'||!['www.mercadopago.com.br','mercadopago.com.br'].includes(url.host)||url.username||url.password)throw Error('INVALID_PREFERENCE');
 return url.href;
}

export async function checkout(input:{consultationId:string;product:string;email:string;key:string;ownerHash:string;historyQuote:number}){
 const key=requestDigest(input.ownerHash+':'+input.key);
 const fingerprint=requestDigest(JSON.stringify([input.consultationId,input.product,input.email]));
 const db=await database().connect();
 let order;
 try{
 await db.query('BEGIN');
 await db.query("INSERT INTO orders(consultation_id,product_code,email,price_cents,status,owner_hash,checkout_key_hash,checkout_request_hash) SELECT c.id,p.code,$3,p.price_cents,'pending',$4,$5,$6 FROM consultations c CROSS JOIN products p WHERE c.id=$1 AND c.owner_hash=$4 AND c.status='ready' AND c.result->>'simulated'='false' AND p.code=$2 AND p.active AND p.price_cents>$7 ON CONFLICT(checkout_key_hash) DO NOTHING",[input.consultationId,input.product,input.email,input.ownerHash,key,fingerprint,input.historyQuote]);
 const found=await db.query('SELECT o.* FROM orders o JOIN products p ON p.code=o.product_code WHERE o.checkout_key_hash=$1 AND p.active AND p.price_cents>$2 FOR UPDATE OF o',[key,input.historyQuote]);
 order=found.rows[0];
 if(!order||order.checkout_request_hash!==fingerprint||order.price_cents<=input.historyQuote)throw Error('ORDER_UNAVAILABLE');
 if(order.checkout_state==='created'&&order.status==='pending'){await db.query('COMMIT');return {id:order.id,url:checkoutUrl(order.checkout_url)};}
 if(order.checkout_state!=='unstarted'||order.status!=='pending')throw Error('CHECKOUT_REVIEW_REQUIRED');
 await db.query("UPDATE orders SET checkout_state='creating' WHERE id=$1",[order.id]);
 await db.query('COMMIT');
 }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
 try{
 const pref=await mercadoPago().checkout({id:order.id,priceCents:order.price_cents,title:'Placa Car - '+order.product_code});
 if(!pref||typeof pref!=='object'||!('id' in pref)||typeof pref.id!=='string'||!pref.id||!('init_point' in pref))throw Error('INVALID_PREFERENCE');
 const url=checkoutUrl(pref.init_point);
 const saved=await database().query("UPDATE orders SET checkout_state='created',checkout_preference_id=$2,checkout_url=$3 WHERE id=$1 AND checkout_state='creating' AND status='pending'",[order.id,pref.id,url]);
 if(!saved.rowCount)throw Error('ORDER_CHANGED');
 return {id:order.id,url};
 }catch(e){await database().query("UPDATE orders SET checkout_state='uncertain' WHERE id=$1 AND checkout_state='creating'",[order.id]);throw e;}
}
