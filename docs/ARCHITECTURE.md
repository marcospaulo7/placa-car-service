# Architecture
Two repositories, Next.js 16 / React 19 / TypeScript. Backend route handlers, PostgreSQL, ports/adapters and application services. Frontend BFF proxies over Railway private network; backend is not publicly exposed. No Redis/Kafka initially. Durable jobs in PostgreSQL.
## Backend modules
consultations (identity, FIPE, technical, market, budget/idempotency); vehicles (plate and history ports); catalog; orders; payments; reports; notifications; jobs; shared (DB, HMAC/rate limits). SQL migrations via scripts/migrate.cjs with advisory lock. Inspect actual migrations; latest known 007 market reservations. Tables include products, consultations, orders, payments, reports, jobs, provider_budgets/reservations, market_reservations, request guards and payment_review.
## Flow
Browser -> BFF -> POST /api/v1/consultations -> reserve free budget atomically -> identity provider -> optional market reservation against SAME cumulative free-launch budget -> persist result. Session cookie opaque random, HMAC owner hash backend, idempotency scoped to owner. GET /api/v1/products reads DB with release gates. POST /api/v1/orders -> server price and ready consultation -> Checkout Pro. Signed webhook via BFF -> fetch authoritative payment -> verify collector, currency, amount, external reference -> transaction marks paid/enqueues unique report job. Partial/full refunds and duplicate payments need conservative reconciliation. POST /api/v1/orders/status owner-scoped. Worker claims with SKIP LOCKED and lease, cost ceiling, history provider, stores report token hash and payload, delivers email. POST /api/v1/reports reads token, expiry and order state. Recovery currently session-bound; redesign for email proof and generic response.
## Providers
Vehicle identity Placadata, listings Reef, history Placadata/CredPro, email Resend, payment Mercado Pago. All contracts and costs provisional/unverified; adapters injectable for offline unit tests. No live fallback or automatic retry on ambiguous cost. CredPro detailed field mapping and category coverage incomplete. Only use explicit vendor-confirmed canonical version key for market.
## Configuration (names only)
DATABASE_URL, SERVICE_URL, APP_BASE_URL, REQUEST_GUARD_SECRET; VEHICLE_LOOKUP_ENABLED, VEHICLE_PROVIDER, PLACADATA_API_KEY, PLACADATA_LOOKUP_COST_CENTS; LISTING_LOOKUP_ENABLED, LISTING_COMMERCIAL_APPROVED, LISTING_PROVIDER, REEF_API_KEY, LISTING_LOOKUP_COST_CENTS; HISTORY_LOOKUP_ENABLED, HISTORY_PROVIDER, PLACADATA_HISTORY_COST_CENTS, CREDPRO_API_KEY, CREDPRO_PROVENANCE_MAX_CENTS, CREDPRO_COMPLETE_MAX_CENTS, HISTORY_MAX_COST_CENTS; PAYMENTS_ENABLED, CHECKOUT_RELEASE_READY, MP_ACCESS_TOKEN, MP_WEBHOOK_SECRET, MP_COLLECTOR_ID; REPORT_WORKER_ENABLED, EMAIL_ENABLED, EMAIL_PROVIDER, RESEND_API_KEY, EMAIL_FROM; PUBLIC_INDEXING_ENABLED. All release flags off by default. Confirm actual code before adding config.
## Infrastructure
Existing private Railway project placa-car, backend/frontend/Postgres provisioned; monitored branch feature/project-foundation only, PR deploys off per prior configuration. Development branches not deployed. No public domain. Existing MP token/secret placeholders configured without deploy; no real credentials accessed. Do not change infrastructure in this handoff.


## V1 comercial

Frontend Next.js e BFF continuam responsáveis por composição de tela, origem, limites de corpo e cookies. A prévia pública exige Turnstile e metadados autenticados do BFF para a origem do cliente. No backend, validação, orçamento e cache são separados da integração externa. A API Placas implementa a porta de identificação canônica. O adaptador de histórico continua independente e associado aos produtos pagos.

PostgreSQL arbitra a deduplicação e a reserva diária e mensal da prévia. As vendas conservam reserva, webhook e fila próprios. A autenticação por e-mail reutiliza o adaptador transacional. O backend valida sessão e titularidade em cada leitura. A observabilidade é agregada e restrita ao backend privado. Ver [UX_REDESIGN.md](UX_REDESIGN.md) para configurações e sequência de liberação.

## Finalização comercial — 2026-12-11

O modo comercial usa a jornada Gratuito/Completo no catálogo público. O SKU histórico `provenance` preserva o vínculo dos pedidos com banco, pagamento e worker. A divulgação de campos acompanha a cobertura liberada pelo backend. A tela de prévia recebe somente placa, marca, modelo e ano. Dados de proprietário, documentos, RENAVAM, débitos, multas e restrições ficam fora do novo relatório.

A seleção da fonte de prévia é independente da configuração de histórico. Placadata e API Placas são mutuamente exclusivas por consulta. Banco, reserva financeira e idempotência coordenam instâncias concorrentes. Um envelope manual conservador de saldo protege a operação compartilhada com os relatórios pagos. Cache de prévias depende de autorização específica do fornecedor.

Os dois serviços de produção do Railway acompanham `release/commercial-v1`. O backend roda migrações antes do healthcheck. O frontend público acessa o backend pela origem privada. As descrições anteriores da infraestrutura e da oferta são históricas. Ver [UX_REDESIGN.md](UX_REDESIGN.md) para o procedimento de operação e reversão.

## Evolução do catálogo

O catálogo comercial consolidado separa os produtos `technical` e `full` dos SKUs legados. Os novos preços entram inativos e dependem de aprovação, custo compatível e geração validada. A prévia pode informar ano de fabricação quando o fornecedor o retorna expressamente. O ano-modelo continua disponível nos contratos anteriores.

O PostgreSQL separa dados veiculares licenciados de operações e valores financeiros. A CredPro sandbox tem credencial e caminho de execução próprios. O adaptador de produção não aceita a credencial de teste. O consumidor dos dados do sandbox não os publica como relatórios comerciais.
