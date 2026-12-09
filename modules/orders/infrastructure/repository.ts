import {database} from '../../shared/db';
export async function createOrder(consultationId:string,product:string,email:string){
 if(!['provenance','complete'].includes(product)||email.length>254||!/^\S+@\S+\.\S+$/.test(email))throw Error('INVALID_ORDER');
 const result=await database().query(`INSERT INTO orders(consultation_id,product_code,email,price_cents,status)
 SELECT c.id,p.code,$3,p.price_cents,'pending' FROM consultations c CROSS JOIN products p
 WHERE c.id=$1 AND c.status='ready' AND p.code=$2 AND p.active AND p.price_cents>0
 AND COALESCE(c.result->>'simulated','false')='false' RETURNING id,price_cents,product_code`,[consultationId,product,email]);
 if(!result.rowCount)throw Error('ORDER_UNAVAILABLE');
 return result.rows[0];
}
