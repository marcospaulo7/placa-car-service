# Release gates
Payments and email default disabled. Configure secrets only in backend Railway variables, never NEXT_PUBLIC variables, Git, logs or browser. Separate Mercado Pago application recommended. No copying existing production secrets.
Before release: verify official provider contracts and webhook signature format, test sandbox with explicit authorization, validate merchant identity and duplicate payments, implement refunds and reconciliation, durable report worker, private report access, retention/deletion, rate limiting at trusted ingress, dependency audit, integration tests and consent/privacy notice.
Vehicle vendor selection: require resale rights, field-level coverage, price per successful and failed lookup, SLA, data provenance, LGPD obligations and sample response without paid calls. FIPE reference is not actual transaction price.
SEO: index only public landing and explanatory pages; noindex checkout and reports; never put plate, email or report token in analytics. Use canonical URL only after domain is chosen.

## Sequência para a próxima liberação

Consulta gratuita e checkout têm liberações independentes.

1. **Consulta real gratuita.** Confirmar a licença, os campos retornados e o custo máximo por consulta com o fornecedor de identificação. Configurar `VEHICLE_PROVIDER`, a credencial do fornecedor, o custo em centavos e `REQUEST_GUARD_SECRET` no backend. Confirmar a cota `free-launch` e liberar `VEHICLE_LOOKUP_ENABLED` só depois da aprovação do gasto. A comparação de anúncios exige aprovação própria e consome a mesma cota.
2. **Mercado Pago.** Confirmar a conta e o ambiente correspondentes a `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET` e `MP_COLLECTOR_ID`. O webhook de pagamentos aponta para `https://<domínio-do-frontend>/api/webhooks/mercado-pago`. Configurar `APP_BASE_URL` como origem HTTPS do frontend. Em validação autorizada, conferir assinatura, confirmação do valor e destinatário, estorno e duplicidade. O retorno do checkout apenas informa o estado ao cliente.
3. **Entrega e catálogo.** Validar o histórico por plano, o teto de custo, o worker privado agendado e a entrega de e-mail. Revisar termos, preços, retenção e margem. Os planos pagos começam inativos no catálogo. A liberação exige ativá-los em uma etapa explícita depois da validação. Manter a criação de novas compras pausada até essa aprovação.
