import { database } from '../../shared/db';

export async function recoverExpiredJobs() {
  // The generation worker may have reached the paid provider before losing its lease.
  // Only known delivery attempts still within their idempotency window can return to pending.
  await database().query(
    `WITH expired AS (
       SELECT id,
         kind = 'deliver-report'
           AND lease_until IS NOT NULL
           AND attempts BETWEEN 1 AND 3
           AND COALESCE(delivery_started_at > now() - interval '55 minutes', false)
           AS can_retry
       FROM jobs
       WHERE status = 'processing' AND (lease_until IS NULL OR lease_until <= now())
         AND kind IN ('deliver-report', 'generate-report')
       ORDER BY lease_until NULLS FIRST, id
       FOR UPDATE SKIP LOCKED LIMIT 100
     )
     UPDATE jobs j SET
       status = CASE WHEN expired.can_retry THEN 'pending' ELSE 'review' END,
       lease_until = NULL,
       available_at = CASE WHEN expired.can_retry THEN now() + interval '5 minutes' ELSE j.available_at END
     FROM expired WHERE j.id = expired.id`,
  );
}
