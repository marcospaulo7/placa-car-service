import { createHash, createHmac } from 'node:crypto';
import { database } from './db';
export function requestDigest(value:string){return createHash('sha256').update(value).digest('hex');}
export function subjectDigest(value:string,secret:string){
  if(Buffer.byteLength(secret)<32) throw new Error('Invalid guard configuration');
  return createHmac('sha256',secret).update(value).digest('hex');
}
export async function allowRequest(scope:string,subjectHash:string,limit:number){
  if(!Number.isSafeInteger(limit)||limit<1) throw new Error('Invalid limit');
  const result=await database().query(
    `INSERT INTO request_rate_windows(scope,subject_hash,window_start,hits)
     VALUES($1,$2,date_trunc('minute',now()),1)
     ON CONFLICT(scope,subject_hash,window_start) DO UPDATE SET hits=request_rate_windows.hits+1
     WHERE request_rate_windows.hits<$3 RETURNING hits`,[scope,subjectHash,limit]);
  return result.rowCount===1;
}
