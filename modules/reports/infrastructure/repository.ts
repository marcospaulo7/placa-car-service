import {z} from 'zod';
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
const reportVehicle = z.object({
 plate:z.string(),
 make:z.string().trim().min(1),
 model:z.string().trim().min(1),
 year:z.number().int().min(1886).max(9999),
});

export async function readReport(token:string){
 if(!/^[A-Za-z0-9_-]{43}$/.test(token))return null;
 const result=await database().query(
  `SELECT r.payload,c.plate,c.result->'vehicle' AS vehicle,
          c.result->>'vehicleSource' AS source,c.created_at AS consulted_at
   FROM reports r
   JOIN orders o ON o.id=r.order_id
   JOIN consultations c ON c.id=o.consultation_id
   WHERE (r.token_hash=$1 OR r.recovery_token_hash=$1) AND r.expires_at>now() AND o.status='ready' AND NOT o.guest_email_access`,
  [digest(token)]
 );
 const row=result.rows[0];
 const payload=row?.payload??null;
 if(!payload || typeof payload!=='object' || Array.isArray(payload))return payload;
 const vehicle=reportVehicle.safeParse(row.vehicle);
 if(!vehicle.success || vehicle.data.plate!==row.plate)return payload;
 const source=row.source==='placadata' || row.source==='credpro' ? row.source : undefined;
 return {...payload,vehicleIdentity:{...vehicle.data,source,consultedAt:row.consulted_at}};
}
