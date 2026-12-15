import {database} from '../../shared/db';

type ReportJob = { id: string; order_id: string; attempts: number };
export async function claimReportJob(legacyEnabled = true){
 const result=await database().query<ReportJob>(`WITH candidate AS (
 SELECT j.id FROM jobs j JOIN orders o ON o.id=j.order_id
 WHERE o.product_code NOT IN ('technical','full') AND j.kind='generate-report' AND j.status='pending' AND j.available_at<=now()
   AND ($1 OR o.guest_access_hash IS NOT NULL)
 ORDER BY j.available_at FOR UPDATE OF j SKIP LOCKED LIMIT 1)
 UPDATE jobs j SET status='processing',attempts=attempts+1,lease_until=now()+interval '5 minutes'
 FROM candidate WHERE j.id=candidate.id RETURNING j.id,j.order_id,j.attempts`, [legacyEnabled]);
 return result.rows[0]??null;
}
