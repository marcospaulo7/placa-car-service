import {database} from '../../shared/db';
export async function recoverExpiredJobs(){
 // A paid provider call may have happened before a crash. Never automatically repeat it.
 return database().query("UPDATE jobs SET status='review',lease_until=NULL WHERE status='processing' AND lease_until<now() AND kind='generate-report'");
}
export async function completeJob(id:string){
 return database().query("UPDATE jobs SET status='done',lease_until=NULL WHERE id=$1 AND status='processing' AND lease_until>now()",[id]);
}
