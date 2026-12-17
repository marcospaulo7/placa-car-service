CREATE INDEX provider_requests_recent_outcomes_idx
ON provider_requests(provider, finished_at DESC, operation_id DESC)
WHERE environment='production' AND finished_at IS NOT NULL;
