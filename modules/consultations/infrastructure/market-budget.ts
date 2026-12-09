import {database} from '../../shared/db';
export async function reserveMarket(id:string,cost:number){
 if(!Number.isSafeInteger(cost)||cost<=0)throw Error('INVALID_COST');
 const db=await database().connect();
 try{
 await db.query('BEGIN');
 const inserted=await db.query("INSERT INTO market_reservations(consultation_id,cost_cents,status) VALUES($1,$2,'reserved') ON CONFLICT DO NOTHING RETURNING consultation_id",[id,cost]);
 if(!inserted.rowCount){await db.query('ROLLBACK');return false;}
 const budget=await db.query("UPDATE provider_budgets SET reserved_cents=reserved_cents+$1 WHERE scope='market-launch' AND reserved_cents+$1<=limit_cents RETURNING scope",[cost]);
 if(!budget.rowCount){await db.query('ROLLBACK');return false;}
 await db.query('COMMIT');return true;
 }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
}
export async function settleMarket(id:string,status:'charged'|'uncertain'){
 await database().query("UPDATE market_reservations SET status=$2 WHERE consultation_id=$1 AND status='reserved'",[id,status]);
}
