import {database} from '../../shared/db';
export async function settleReservation(id:string,outcome:'charged'|'uncertain'|'released'){
 const db=await database().connect();
 try{
 await db.query('BEGIN');
 const result=await db.query("SELECT scope,cost_cents,status FROM provider_reservations WHERE consultation_id=$1 FOR UPDATE",[id]);
 const row=result.rows[0];
 if(!row||!['reserved','uncertain'].includes(row.status)){await db.query('ROLLBACK');return false;}
 if(outcome==='released')await db.query('UPDATE provider_budgets SET reserved_cents=reserved_cents-$2 WHERE scope=$1',[row.scope,row.cost_cents]);
 await db.query('UPDATE provider_reservations SET status=$2 WHERE consultation_id=$1',[id,outcome]);
 await db.query('COMMIT');return true;
 }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
}
