import { createHash, createHmac } from 'node:crypto';
import { database } from './db';
import { consumeSlidingWindow } from './sliding-rate-limit';
export function requestDigest(value:string){return createHash('sha256').update(value).digest('hex');}
export function subjectDigest(value:string,secret:string){
  if(Buffer.byteLength(secret)<32) throw new Error('Invalid guard configuration');
  return createHmac('sha256',secret).update(value).digest('hex');
}
export async function allowRequest(scope:string,subjectHash:string,limit:number,windowSeconds=60){
  return consumeSlidingWindow(database(),scope,subjectHash,limit,windowSeconds);
}
