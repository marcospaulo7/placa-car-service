# Release gates
Payments and email default disabled. Configure secrets only in backend Railway variables, never NEXT_PUBLIC variables, Git, logs or browser. Separate Mercado Pago application recommended. No copying existing production secrets.
Before release: verify official provider contracts and webhook signature format, validate merchant identity and duplicate payments, implement refunds and reconciliation, durable report worker, private report access, retention/deletion, rate limiting at trusted ingress, dependency audit, integration tests and consent/privacy notice.
Vehicle vendor selection: require resale rights, field-level coverage, price per successful and failed lookup, SLA, data provenance, LGPD obligations and sample response without paid calls. FIPE reference is not actual transaction price.
SEO: index only public landing and explanatory pages; noindex checkout and reports; never put plate, email or report token in analytics. Use canonical URL only after domain is chosen.

## Sequência para a próxima liberação

Consulta gratuita e checkout têm liberações independentes.

1. **Consulta real gratuita.** Confirmar a licença, os campos retornados e o custo máximo por consulta com o fornecedor de identificação. Configurar `VEHICLE_PROVIDER`, a credencial do fornecedor, o custo em centavos e `REQUEST_GUARD_SECRET` no backend. Confirmar a cota `free-launch` e liberar `VEHICLE_LOOKUP_ENABLED` só depois da aprovação do gasto. A comparação de anúncios exige aprovação própria e consome a mesma cota.
2. **Mercado Pago.** Confirmar a conta e o ambiente correspondentes a `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET` e `MP_COLLECTOR_ID`. O webhook de pagamentos aponta para `https://<domínio-do-frontend>/api/webhooks/mercado-pago`. Configurar `APP_BASE_URL` como origem HTTPS do frontend. Em validação autorizada, conferir assinatura, confirmação do valor e destinatário, estorno e duplicidade. O retorno do checkout apenas informa o estado ao cliente.
3. **Entrega e catálogo.** Validar o histórico por plano, o teto de custo, o worker privado agendado e a entrega de e-mail. Revisar termos, preços, retenção e margem. Os planos pagos começam inativos no catálogo. A liberação exige ativá-los em uma etapa explícita depois da validação. Manter a criação de novas compras pausada até essa aprovação.

## Preparação do Procedência em produção

O responsável optou pelo Mercado Pago em produção. A liberação de vendas e qualquer pedido real dependem de autorização posterior. Manter `PUBLIC_REPORT_CHECKOUT_ENABLED=false` durante a preparação.

| Integração | Confirmação necessária |
|---|---|
| Mercado Pago | Aplicação e vendedor de produção, `MP_CHECKOUT_MODE=production`, webhook de pagamentos do frontend e tarifa efetiva da conta por meio de pagamento. A conciliação exige que `live_mode` corresponda ao modo registrado no pedido e ao modo da configuração. |
| Placadata | Produto de histórico, licença de exibição, cobertura de cada categoria e teto cobrado mesmo quando houver falha. R$ 1,90 é referência pública. O débito confirmado de R$ 0,10 é da identificação simples. |
| Resend | Domínio verificado, remetente autorizado e chave de envio configurada no backend. |
| Worker | Disparo privado e confirmação dos segredos independentes de entrega e disparo. |

## Ordem para a liberação comercial

1. Aprovar cobertura, custos, margem, termos, privacidade, atendimento e retenção. Ver as minutas `terms-draft.md`, `privacy-draft.md`, `data-retention.md` e a análise de preço em `vendor-evaluation.md`.
2. Verificar o ambiente com `npm run release:check -- production` quando a configuração estiver disponível. O comando só avalia a configuração local e imprime nomes de pendências.
3. Após autorização expressa, liberar apenas o Procedência a R$ 12,90. Acompanhar o primeiro pedido autorizado, incluindo webhook, geração, entrega e recuperação. O relatório com cobertura indisponível em todas as categorias segue para revisão.
4. Para suspender novas compras, desabilitar `CHECKOUT_RELEASE_READY`. Preservar conciliação e entrega de pedidos existentes. Uma consulta com cobrança incerta segue para revisão sem repetição automática.

## Regras de lançamento por plano

| Decisão | Condição de liberação |
|---|---|
| Procedência — R$ 12,90 cadastrados | Homologar previsão e débito real do histórico Placadata, cobertura por categoria, licença de exibição, pagamento, entrega e recuperação. O relatório diferencia registros encontrados, ausência confirmada e indisponibilidade. A margem por pedido a R$ 12,90 desconta identificação, histórico, tarifa efetiva do Mercado Pago, entrega, tributos e a parcela dos custos operacionais. |
| Completo — referência de R$ 29,90 | Mantê-lo inativo até aprovar o preço e validar a diferença de cobertura. Na Placadata, configurar `PLACADATA_COMPLETE_HISTORY_COST_CENTS`; ficha técnica e FIPE entram quando correspondem à versão identificada, a partir da mesma resposta. Um retorno sem complementos verificáveis segue para revisão. |
| Recall opcional | Na CredPro, o Completo só solicita recall com `CREDPRO_COMPLETE_RECALL_ENABLED=true` e teto próprio em `CREDPRO_COMPLETE_WITH_RECALL_MAX_CENTS`. Confirmar o total, apresentar a inclusão no catálogo e validar cobertura e formato antes da venda. O fornecedor anuncia R$ 0,90 para o item. O checkout do Completo com CredPro fica bloqueado enquanto faltarem complementos verificáveis do plano base. |
| Renajud e fotos de leilão | Itens fora da oferta desta etapa. Exigem cobertura, licença, custo, tratamento de dados e preço próprio aprovados antes da integração comercial. |
| Limites e preço | Manter registro da fonte, custo máximo por fornecedor e cota disponível. Confirmar a taxa real do meio de pagamento e margem. A cota acumulada do piloto de placa é separada do custo reservado do histórico. |
| Termos e privacidade | Aprovar minutas, identificação do controlador, canal de direitos, destinatários, base de tratamento e política de cancelamento. Documentar prazo de retenção de pedidos, registros de pagamento e backups; o prazo técnico do link do relatório é de 30 dias. |
| Operação | Conferir destinatário, Resend, execução privada do worker e interrupção de novas vendas pela flag de checkout. Acompanhar pedidos em revisão e definir atendimento antes da liberação. |

A implantação do código não autoriza a ativação comercial. Preços de referência e custos anunciados dependem de aprovação e verificação na conta antes de venda.

## Implantação do fluxo simulado e configuração gradual

No backend, `DEMO_FLOW_ENABLED=true` habilita apenas a simulação. Ela usa o `REQUEST_GUARD_SECRET` existente para assinar códigos temporários sem criar pedidos no banco. O frontend aponta `SERVICE_URL` para a origem do backend e aceita requisições da origem do app conhecida pela plataforma ou definida em `APP_BASE_URL`.

| Etapa real | Configuração pendente |
|---|---|
| Mercado Pago | `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `MP_COLLECTOR_ID`, modo e webhook da aplicação correspondente. Conferir a configuração de produção antes da liberação autorizada. |
| Histórico | `HISTORY_PROVIDER`, chave do fornecedor, teto por plano e `HISTORY_MAX_COST_CENTS`, conforme cobertura e custo aprovados. |
| Entrega | `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, `EMAIL_FROM`, `REPORT_DELIVERY_SECRET` e execução privada do worker com `WORKER_TRIGGER_SECRET`. |
| Checkout público | Manter `PUBLIC_REPORT_CHECKOUT_ENABLED=false` até liberação explícita. O catálogo também exige as outras flags e um plano ativo. Cadastrar credenciais sozinho não abre vendas. |

Registrar valores reais apenas nas variáveis privadas do backend. Se for necessário operar no Heroku, os exemplos de variáveis continuam aplicáveis, com origens e conectividade do novo host configuradas separadamente.
