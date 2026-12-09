import {database} from '../../shared/db';
export async function recoverExpiredJobs(){
 // A paid provider call may have happened before a crash. Never automatically repeat it.
 await database().query("UPDATE jobs SET status=CASE WHEN attempts>=4 THEN 'review' ELSE 'pending' END,lease_until=NULL,available_at=now()+interval '5 minutes' WHERE status='processing' AND lease_until<now() AND kind='deliver-report'");
 return database().query("UPDATE jobs SET status='review',lease_until=NULL WHERE status='processing' AND lease_until<now() AND kind='generate-report'");
}
export async function completeJob(id:string){
 return database().query("UPDATE jobs SET status='done',lease_until=NULL WHERE id=$1 AND status='processing' AND lease_until>now()",[id]);
}
