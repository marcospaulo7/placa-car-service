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

## Homologação conjunta do Procedência com a Placadata

1. Usar o ambiente Railway existente e uma conta/credenciais de teste do Mercado Pago. O pedido registra o modo de checkout e só é conciliado se o campo `live_mode` do provedor corresponder a esse modo e ao configurado no backend. Usar `MP_CHECKOUT_MODE=sandbox` no backend. O checkout exige `sandbox_init_point` com domínio de sandbox nesse modo. Conferir a compatibilidade com o contrato da conta antes de habilitar. Não misturar credenciais do Mercado Pago. Encerrar ou revisar os pedidos de teste pendentes antes da troca para modo de produção.
2. Usar `HISTORY_PROVIDER=placadata` e confirmar no painel o custo e a disponibilidade da consulta de procedência completa. Preencher `PLACADATA_HISTORY_COST_CENTS` e `HISTORY_MAX_COST_CENTS` de acordo com o teto confirmado. O custo da identificação usa uma configuração separada. A autenticação de proprietário é necessária na consulta e na criação do checkout.
3. Configurar origem HTTPS, webhook de pagamentos, Resend e agendador privado. Na liberação de teste, ativar somente o produto `provenance` vigente e as flags documentadas. O produto `complete` permanece inativo com Placadata. A compra em sandbox separa a cobrança do usuário, mas a consulta real ao provedor pode consumir saldo. Somente o responsável pode iniciar esse teste.
4. Usar a consulta privada, pagar com o comprador de teste, conferir o webhook autenticado, execução do job, e-mail, acesso e reenvio do relatório. Incluir retorno sem cobertura, estorno e duplicidade. Quando nenhuma categoria tiver evidência confirmada, o job vai para revisão sem entregar relatório vazio. Registrar o consumo do fornecedor e nunca disparar nova consulta como tentativa automática.

### Configuração ainda a preencher no Railway

A preparação usa o ambiente de produção existente, com o checkout do Mercado Pago em sandbox. Permanecem desligados `PAYMENTS_ENABLED`, `CHECKOUT_RELEASE_READY`, `HISTORY_LOOKUP_ENABLED`, `REPORT_WORKER_ENABLED` e `EMAIL_ENABLED`. A consulta simples privada permanece disponível.

| Integração | Pendente antes da rodada conjunta |
|---|---|
| Mercado Pago | Confirmar que `MP_ACCESS_TOKEN` e `MP_WEBHOOK_SECRET` correspondem à aplicação de teste. Preencher `MP_COLLECTOR_ID` com o vendedor de teste e configurar a notificação de pagamentos no caminho `/api/webhooks/mercado-pago` do frontend. |
| Placadata | Confirmar no painel o produto de histórico e o teto de R$ 1,90 para o primeiro teste. A consulta real só deve ser iniciada pelo responsável. |
| Resend | Preencher `RESEND_API_KEY` e `EMAIL_FROM` com remetente autorizado e escolher um destinatário de teste próprio. |
| Worker | Substituir `REPORT_DELIVERY_SECRET` e `WORKER_TRIGGER_SECRET` por valores independentes e configurar a invocação privada com o comando documentado em `worker-operations.md`. |

Pedidos anteriores sem modo registrado são encaminhados para revisão se receberem evento conciliável. Manter atenção aos pedidos de teste pendentes ao trocar o modo. Não registrar credenciais nem dados de veículo na evidência de homologação.

## Ordem para a liberação comercial

1. Concluir a homologação em sandbox no ambiente existente. Guardar a evidência do pagamento de teste, webhook, histórico autorizado, geração, e-mail e recuperação. Confirmar o custo efetivo, a cobertura contratada, o remetente e os termos de privacidade e retenção.
2. Encerrar ou revisar ordens de sandbox pendentes antes de trocar para a aplicação e credenciais de produção do Mercado Pago. Aguardar autorização explícita para habilitar cobranças. Confirmar o agendamento privado do worker.
3. No backend, rodar `npm run release:check -- sandbox` para a homologação ou `npm run release:check -- production` para o lançamento. A verificação usa a configuração local e só imprime os nomes das pendências. Ela não chama provedores, não valida a conta externa e não verifica o catálogo nem executa o worker.
4. Na liberação autorizada, ativar apenas o Procedência a R$ 12,90 no catálogo e liberar a criação de pedidos depois da confirmação dos requisitos. Manter o plano Completo inativo. Verificar a oferta e a rastreabilidade do primeiro pedido autorizado.
5. Se for necessário pausar novas compras, desabilitar `CHECKOUT_RELEASE_READY`. Manter a conciliação de pedidos existentes e revisar a fila antes de desligar histórico, envio ou worker. Não repetir consultas de histórico cobradas quando houver dúvida sobre o resultado.

## Regras de lançamento por plano

| Decisão | Condição de liberação |
|---|---|
| Procedência — R$ 12,90 cadastrados | Homologar previsão e débito real do histórico Placadata, cobertura por categoria, licença de exibição, pagamento, entrega e recuperação. O relatório diferencia registros encontrados, ausência confirmada e indisponibilidade. |
| Completo — referência de R$ 29,90 | Mantê-lo inativo até aprovar o preço e validar a diferença de cobertura. Na Placadata, configurar `PLACADATA_COMPLETE_HISTORY_COST_CENTS`; ficha técnica e FIPE entram quando correspondem à versão identificada, a partir da mesma resposta. Um retorno sem complementos verificáveis segue para revisão. |
| Recall opcional | Na CredPro, o Completo só solicita recall com `CREDPRO_COMPLETE_RECALL_ENABLED=true` e teto próprio em `CREDPRO_COMPLETE_WITH_RECALL_MAX_CENTS`. Confirmar o total, apresentar a inclusão no catálogo e validar cobertura e formato antes da venda. O catálogo público indica custo de R$ 0,90 para o item, sem consulta comercial realizada nesta etapa. |
| Renajud e fotos de leilão | Itens fora da oferta desta etapa. Exigem cobertura, licença, custo, tratamento de dados e preço próprio aprovados antes da integração comercial. |
| Limites e preço | Manter registro da fonte, custo máximo por fornecedor e cota disponível. Confirmar a taxa real do meio de pagamento e margem. A cota acumulada do piloto de placa é separada do custo reservado do histórico. |
| Termos e privacidade | Aprovar minutas, identificação do controlador, canal de direitos, destinatários, base de tratamento e política de cancelamento. Documentar prazo de retenção de pedidos, registros de pagamento e backups; o prazo técnico do link do relatório é de 30 dias. |
| Operação | Conferir destinatário, Resend, execução privada do worker e interrupção de novas vendas pela flag de checkout. Acompanhar pedidos em revisão e definir atendimento antes da liberação. |

A implantação do código não autoriza a ativação comercial. Preços de referência e custos anunciados dependem de aprovação e verificação na conta antes de venda.

## Implantação do fluxo simulado e configuração gradual

No backend, `DEMO_FLOW_ENABLED=true` habilita apenas a simulação. Ela usa o `REQUEST_GUARD_SECRET` existente para assinar códigos temporários sem criar pedidos no banco. O frontend aponta `SERVICE_URL` para a origem do backend e aceita requisições da origem do app conhecida pela plataforma ou definida em `APP_BASE_URL`.

| Etapa real | Configuração pendente |
|---|---|
| Mercado Pago | `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `MP_COLLECTOR_ID`, modo e webhook da aplicação correspondente. Validar no ambiente de teste antes de liberar cobrança. |
| Histórico | `HISTORY_PROVIDER`, chave do fornecedor, teto por plano e `HISTORY_MAX_COST_CENTS`, conforme cobertura e custo aprovados. |
| Entrega | `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, `EMAIL_FROM`, `REPORT_DELIVERY_SECRET` e execução privada do worker com `WORKER_TRIGGER_SECRET`. |
| Checkout público | Manter `PUBLIC_REPORT_CHECKOUT_ENABLED=false` até liberação explícita. O catálogo também exige as outras flags e um plano ativo. Cadastrar credenciais sozinho não abre vendas. |

Registrar valores reais apenas nas variáveis privadas do backend. Se for necessário operar no Heroku, os exemplos de variáveis continuam aplicáveis, com origens e conectividade do novo host configuradas separadamente.
