import { database } from '../../shared/db';
import { placadataBalanceBlocked, lockPlacadataBalance, placadataOperationalBalance, placadataPaidReserve, remainingPlacadataBalance } from '../../shared/placadata-balance';
export async function reserveFreeLookup(consultationId:string,costCents:number,providerCode?:string):Promise<boolean>{
  if(!Number.isSafeInteger(costCents)||costCents<=0) throw new Error('Invalid provider cost');
  const db=await database().connect();
  try{
    await db.query('BEGIN');
    const balance = providerCode === 'placadata' ? placadataOperationalBalance() : undefined;
    if (providerCode === 'placadata') {
      await lockPlacadataBalance(db);
      const paidReserve = placadataPaidReserve();
      if (paidReserve ? await remainingPlacadataBalance(db, balance) < paidReserve + costCents
        : await placadataBalanceBlocked(db)) {
        await db.query('ROLLBACK');
        return false;
      }
    }
    const updated=await db.query("UPDATE provider_budgets SET reserved_cents=reserved_cents+$1 WHERE scope='free-launch' AND reserved_cents+$1<=limit_cents RETURNING scope",[costCents]);
    if(!updated.rowCount){await db.query('ROLLBACK');return false;}
    await db.query("INSERT INTO provider_reservations(consultation_id,scope,cost_cents,status,provider_code) VALUES($1,'free-launch',$2,'reserved',$3)",[consultationId,costCents,providerCode??null]);
    await db.query('COMMIT');return true;
  }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
}
