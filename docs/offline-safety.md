# Offline safety work
No live provider, payment or email calls. No secrets are required for these commits.
Request guards are primitives, not yet wired to public endpoints. Use a trusted ingress identity, HMAC with a separately provisioned secret, and fail closed on database failure. Never trust arbitrary forwarded IP headers. Idempotency keys must be generated randomly by clients and reused for retries; scope by authenticated principal or anonymous session before exposing results. Add retention and cleanup, concurrency tests, and recovery of abandoned pending consultations before enabling real providers.
The free budget remains cumulative, not automatically reset. Ambiguous provider outcomes retain the reservation until reconciled. No automatic retry of chargeable calls without provider idempotency.
Do not merge or deploy this branch without explicit cost authorization.
