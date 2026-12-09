import {randomBytes,createHash} from 'node:crypto';
import {database} from '../../shared/db';
export async function recoverReport(orderId:string,ownerHash:string,deliver:(email:string,token:string)=>Promise<void>){
 const token=randomBytes(32).toString('base64url');
 const result=await database().query(`UPDATE reports r SET token_hash=$3 FROM orders o
 WHERE r.order_id=o.id AND o.id=$1 AND o.owner_hash=$2 AND o.status='ready' AND r.expires_at>now()
 RETURNING o.email`,[orderId,ownerHash,createHash('sha256').update(token).digest('hex')]);
 if(result.rowCount)await deliver(result.rows[0].email,token);
}
