import { database } from '../../shared/db';
import { requestDigest } from '../../shared/request-guards';
export async function claimConsultation(key:string,plate:string,subjectHash:string){
  if(!/^[A-Za-z0-9_-]{16,128}$/.test(key)) throw new Error('INVALID_IDEMPOTENCY_KEY');
  const db=await database().connect();
  const keyHash=requestDigest(key),requestHash=requestDigest(plate);
  try{
    await db.query('BEGIN');
    const claim=await db.query("INSERT INTO request_idempotency(scope,key_hash,request_hash) VALUES('free', $1,$2) ON CONFLICT DO NOTHING RETURNING key_hash",[keyHash,requestHash]);
    if(claim.rowCount){
      const c=await db.query("INSERT INTO consultations(plate,status,owner_hash) VALUES($1,'pending',$2) RETURNING id",[plate,subjectHash]);
      const id:string=c.rows[0].id;
      await db.query("UPDATE request_idempotency SET consultation_id=$2 WHERE scope='free' AND key_hash=$1",[keyHash,id]);
      await db.query('COMMIT');return {kind:'created' as const,id};
    }
    const existing=await db.query("SELECT request_hash,consultation_id FROM request_idempotency WHERE scope='free' AND key_hash=$1",[keyHash]);
    await db.query('COMMIT');
    const row=existing.rows[0];
    if(!row||row.request_hash!==requestHash)return {kind:'conflict' as const};
    return {kind:'existing' as const,id:row.consultation_id as string};
  }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
}
