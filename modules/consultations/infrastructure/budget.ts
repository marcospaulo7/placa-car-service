import { database } from '../../shared/db';
export async function reserveFreeLookup(consultationId:string,costCents:number):Promise<boolean>{
  if(!Number.isSafeInteger(costCents)||costCents<=0) throw new Error('Invalid provider cost');
  const db=await database().connect();
  try{
    await db.query('BEGIN');
    const updated=await db.query("UPDATE provider_budgets SET reserved_cents=reserved_cents+$1 WHERE scope='free-launch' AND reserved_cents+$1<=limit_cents RETURNING scope",[costCents]);
    if(!updated.rowCount){await db.query('ROLLBACK');return false;}
    await db.query("INSERT INTO provider_reservations(consultation_id,scope,cost_cents,status) VALUES($1,'free-launch',$2,'reserved')",[consultationId,costCents]);
    await db.query('COMMIT');return true;
  }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
}
