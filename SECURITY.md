# Segurança do Placa Car

## Modelo de ameaças

| Fronteira | Dados e risco | Controle esperado |
|---|---|---|
| Navegador → frontend e BFF | Origem, cookies, placa, e-mail, preço e IDs fornecidos pelo cliente | Validação de origem, sessão de e-mail, corpo limitado, preços do servidor |
| BFF → backend no Railway | Manipulação de identidade de origem e bypass de proteções | Rede privada e assinatura da prévia com timestamp e IP validado |
| Backend → PostgreSQL | Leitura entre usuários, alteração de consultas SQL e corridas financeiras | Parâmetros SQL, autorização por identidade, locks de reserva e privilégios mínimos |
| Cloudflare Turnstile e Resend | Reuso de desafio e consumo de franquia de e-mail | Validação no servidor e cotas distribuídas |
| Webhook e API Mercado Pago | Pagamento falso, repetido ou fora de ordem | HMAC, consulta independente, valor e identidade do pedido, transação idempotente |
| Placadata, CredPro e API Placas | Custo por chamada, bloqueio parcial ou dado não confiável | Reserva antecipada, seleção explícita, timeout, projeção autorizada, sandbox isolado |
| PostHog | Vazamento de identificadores e interferência na aplicação | Projeção de eventos, consentimento para eventos comportamentais e coleta independente da autorização |

A auditoria usa OWASP Top 10, API Security Top 10 e ASVS como critérios de revisão. As fronteiras mais sensíveis são controle de acesso, consumo de recursos e integridade de pagamentos. Enviar relatos de segurança em canal privado do responsável pelo projeto.

## Correções e evidências

| Área | Severidade | Correção | Evidência |
|---|---|---|---|
| Corpo de requisições | P1 | Leitura limitada a 4 KiB com prazo de 5 segundos nas rotas JSON | Testes de corpo excedente, JSON inválido e formato rejeitado |
| Entrega de webhooks duplicados | P1 | Migração 032 toma lease por notificação autenticada. Reenvios concorrentes recebem 503 até a conclusão | PostgreSQL local com 12 claims, uma admissão e retry transitório |
| OTP e e-mail | P1 | Prazo de 5 minutos, três emissões por janela de 15 minutos por endereço, cooldown de 60 segundos e máximo de cinco erros por desafio | Resend simulado, expiração, replay concorrente e cota distribuída |
| Limites econômicos da prévia | P1 | Locks PostgreSQL preservam saldo, deduplicação e tetos. A prévia admite seis chamadas simultâneas globais e três por fornecedor por padrão | Concorrência com PostgreSQL e fornecedor simulado. Uma chamada dentro do orçamento e reserva preservada após falha incerta |
| Preço e acesso a pedidos | P0, controles revisados | Autorização por e-mail verificado, schema estrito e preço contratado no banco | Pedido de outra conta retornou 404, histórico vazio, anônimo 401 e valor não autorizado 400 |

Executar `node --experimental-transform-types tests/security-concurrency.integration.mjs` com PostgreSQL descartável já migrado e acessível em loopback. O teste cria dados sintéticos, simula Turnstile, Resend e fornecedor e usa um banco novo por rodada.

A cota econômica e os limites por IP e sessão usam PostgreSQL. O checkout usa cinco por janela de 15 minutos por sessão e e-mail, além da cota global. A leitura de pedido por sessão usa 20 por minuto. A retenção remove recibos de webhook expirados. O PDF é produzido no navegador a partir dos dados privados já autorizados.

## Riscos residuais

A janela de rate limiting é fixa e admite picos na troca de janela. O teto de concorrência desta entrega cobre a prévia, com recuperação da vaga após 60 segundos. Circuit breakers, controle compartilhado de concorrência dos relatórios pagos e alarmes remotos continuam pendentes. A auditoria de segredos foi por padrões no histórico local. Continuam pendentes scanner dedicado, comprovação de menor privilégio no banco e ensaio de restauração de backup. A confirmação de configuração Railway mostrou o backend sem domínio público. Validação externa do Turnstile e testes de carga no perímetro ainda não foram realizados.

## Segunda rodada de controles

- Circuit breaker por fornecedor nos caminhos da prévia e de componentes pagos. Três resultados operacionais consecutivos de falha, incerteza ou saldo insuficiente nos últimos cinco minutos bloqueiam novas chamadas. As reservas já registradas continuam contabilizadas.
- O checkout novo da Placadata admite cinco pedidos ativos na fila sob a trava financeira. A criação ou consulta de componentes pagos admite três leases ativas por fornecedor no PostgreSQL. O fluxo histórico de execução fora dos componentes não recebeu o limite novo.
- Estorno total e chargeback reavaliam saldo aprovado do pedido sem restaurar automaticamente um pedido em revisão. Casos com financiamento ambíguo entram em revisão.
- Gitleaks 8.28.0 analisou 218 commits do backend e 125 do frontend no histórico disponível, sem achados. A auditoria npm de produção retornou zero alertas em ambos. O workflow executa auditoria, testes, typecheck e Gitleaks com escopo GitHub somente leitura.
- Dump e restauração do PostgreSQL 17 foram exercitados em uma base sintética local. A revisão de privilégios da conta de produção e a restauração de backups reais continuam sem evidência operacional.

## Terceira rodada — admissão e privilégios

O worker legado e os componentes pagos passam a compartilhar a mesma trava por fornecedor e o mesmo limite de três leases. A migração 039 classifica reservas legadas novas; reservas antigas ativas sem classificação contam para ambos. Saturação ou circuito aberto adia o job antes da reserva e não chama o fornecedor. Testes unitários locais de admissão verificaram limite e falha fechada; concorrência real e rollout ainda precisam de validação.

O script de migração aceita MIGRATION_DATABASE_URL e foi preparado um procedimento separado de criação da role runtime em docs/database-runtime-role.md. O banco de produção não foi alterado e a separação só estará efetiva após o cutover privado das credenciais. Chaves de CredPro previamente compartilhadas devem ser revogadas e substituídas no painel do fornecedor, sem reutilização ou registro de valores.

## Quarta rodada — janela móvel e readiness de privilégios

A migração 040 cria uma linha por escopo/sujeito com até 10.000 timestamps. O UPSERT atômico serializa concorrência por chave; janelas são relativas ao relógio PostgreSQL, sem dobrar a cota na virada do minuto. Prévias avaliam global, navegador e IP na mesma transação. OTP diário e orçamento financeiro continuam em contadores de calendário. A limpeza de janelas expira dados após 24 horas em lotes de 5.000. Na transição para o novo armazenamento, as cotas de curto prazo reiniciam uma vez; os tetos monetários permanecem preservados. O teste concorrente PostgreSQL foi estendido para verificar expiração de uma entrada, mas ainda não foi executado nesta rodada.

O worker pode continuar com outras classes de tarefa quando a geração legada está adiada. A role runtime agora recebe SELECT explícito, sem acesso aos dados sandbox. A readiness pode exigir a role restrita com REQUIRE_RESTRICTED_DATABASE_ROLE=true após o cutover; ainda não aplicada ao banco real.

Backup operacional: zero snapshots/agendamentos observados em 19/12/2026. Foi preparado script de exportação criptografada e runbook em docs/backup-recovery.md; não houve exportação, snapshot ou teste de restauração de produção. O destino privado e orçamento continuam dependentes do responsável.

## Proteção contra amplificação de telemetria — 2026-12-19

- Eventos operacionais de segurança (Turnstile, rate limit, circuit breaker, OTP inválido e autorização negada) têm limite de cinco envios por janela móvel de 60 segundos, por tipo e por processo. O máximo conjunto é 25/min por processo para esses cinco tipos; não é teto global da conta PostHog. A aplicação continua aplicando os controles e rejeitando cada requisição normalmente.
- Os painéis PostHog mostram sinais observados, não uma contagem exata de tentativas durante floods. Eventos financeiros e contabilidade PostgreSQL não passam por esse limitador. Sem filas, sem chamadas adicionais ao banco e sem identificadores de usuário no limitador.
