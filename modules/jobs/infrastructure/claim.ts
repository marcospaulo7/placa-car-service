import {database} from '../../shared/db';

type ReportJob = { id: string; order_id: string; attempts: number };
export async function claimReportJob(){
 const result=await database().query<ReportJob>(`WITH candidate AS (
 SELECT id FROM jobs WHERE kind='generate-report' AND status='pending' AND available_at<=now()
 ORDER BY available_at FOR UPDATE SKIP LOCKED LIMIT 1)
 UPDATE jobs j SET status='processing',attempts=attempts+1,lease_until=now()+interval '5 minutes'
 FROM candidate WHERE j.id=candidate.id RETURNING j.id,j.order_id,j.attempts`);
 return result.rows[0]??null;
}
