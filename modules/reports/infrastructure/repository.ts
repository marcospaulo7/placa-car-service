import {randomBytes,createHash} from 'node:crypto';
import {database} from '../../shared/db';
const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
export async function storeReport(orderId:string,payload:unknown){
 const token=randomBytes(32).toString('base64url');
 const db=await database().connect();
 try{
 await db.query('BEGIN');
 const order=await db.query("SELECT id FROM orders WHERE id=$1 AND status IN ('paid','processing') FOR UPDATE",[orderId]);
 if(!order.rowCount)throw Error('ORDER_NOT_PAID');
 await db.query("INSERT INTO reports(order_id,token_hash,payload,expires_at) VALUES($1,$2,$3,now()+interval '30 days')",[orderId,digest(token),JSON.stringify(payload)]);
 await db.query("UPDATE orders SET status='ready' WHERE id=$1",[orderId]);
 await db.query('COMMIT');return token;
 }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
}
export async function readReport(token:string){
 if(!/^[A-Za-z0-9_-]{43}$/.test(token))return null;
 const result=await database().query("SELECT r.payload FROM reports r JOIN orders o ON o.id=r.order_id WHERE (r.token_hash=$1 OR r.recovery_token_hash=$1) AND r.expires_at>now() AND o.status='ready'",[digest(token)]);
 return result.rows[0]?.payload??null;
}
