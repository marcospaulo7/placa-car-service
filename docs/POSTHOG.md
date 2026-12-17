# Observabilidade comercial do Placa Car

Use um projeto PostHog exclusivo do Placa Car. O código segue a separação entre browser, integração de servidor, identificação e camada de privacidade do Personal SaaS. O transporte usa a API REST de captura no BFF para impedir que o navegador envie propriedades livres ao PostHog. Autocapture, replay, geolocalização por IP e perfis identificados ficam desativados. As preferências da página permitem optar voluntariamente pela captura comportamental e revogar o consentimento.

## Configuração

| Variável | Serviço | Uso |
| --- | --- | --- |
| `FEATURE_POSTHOG_ENABLED` | Ambos | Padrão `false`. Habilitar após revisar consentimento, projeto e região. |
| `POSTHOG_HOST` | Backend | `https://us.i.posthog.com` ou `https://eu.i.posthog.com`. |
| `POSTHOG_PROJECT_TOKEN` | Backend | Token de captura do projeto exclusivo. |
| `POSTHOG_ID_SECRET` | Backend | Segredo aleatório dedicado, pelo menos 32 bytes. |
| `POSTHOG_EVENT_BFF_SECRET` | Ambos | Segredo aleatório compartilhado pelo BFF e backend para autenticar a ingestão interna. |
| `POSTHOG_ALLOWED_UTM_CAMPAIGNS` | Backend | Códigos estáticos autorizados, separados por vírgula. |

O navegador recebe um cookie analítico dedicado após optar pela captura. O backend usa HMAC para o pseudônimo e revalida o consentimento antes de eventos comportamentais de servidor. Eventos operacionais têm identidade fixa, com metadados técnicos em lista de permissões. Placa, e-mail, código OTP, referência externa, URLs e payloads de fornecedores ficam fora do evento. Desativar a flag nos dois serviços interrompe a emissão. Manter o segredo do BFF durante a janela de remoção para aceitar opt-out. Rotacionar o segredo de identidade invalida pseudônimos e deduplicação anteriores.

## Painéis

1. **Comercial.** Criar funil ordenado com `landing_page_viewed`, `vehicle_preview_started`, `vehicle_preview_completed`, `report_cta_clicked`, `plan_selected`, `email_otp_verified`, `checkout_started`, `payment_approved`, `report_generated` e `report_viewed`. Duplicar por `plan=technical` e `plan=full`, aplicando o filtro nos passos que carregam plano. Usar tendências de usuários únicos e conversão por canal e dispositivo no primeiro passo, itens clicados por categoria e interesse indisponível. O funil reflete quem consentiu. `report_downloaded` mede acionamento de impressão ou PDF.
2. **Financeiro.** Executar [dashboards.sql](../scripts/analytics/dashboards.sql) no PostgreSQL com papel somente leitura. Agrupar por período, fornecedor e plano. Manter custo estimado, confirmado e incerto em séries separadas. Usar a conciliação verificada de taxas do Mercado Pago para calcular margem de contribuição. Receita bruta menos estornos sem as taxas não é margem líquida. Usar custo agregado da prévia e coorte de conversões do contador comercial para custo de aquisição, indicando se a amostra é consentida.
3. **Operacional.** Plotar sucesso e falha por fornecedor e endpoint com `provider_request_completed` e `provider_request_failed`. Usar percentil 95 de `durationMs`, desagregar 402 e 429 quando o status estiver disponível e acompanhar bloqueios locais e atraso de relatórios pelas consultas SQL. Comparar `report_generated` com `report_generation_failed` por plano para a coorte consentida.
4. **Cache.** Hits e misses no PostHog cobrem acertos locais e misses com reserva externalizada. Usar razão hits/(hits+misses) nesse recorte. Cada hit registra uma chamada evitada e a estimativa do custo unitário vigente em `avoidedCostCents`. Somar essa propriedade para estimar a economia do período. Usar SQL para estoque de registros válidos e expirados antes da limpeza. A disponibilidade de atualização por categoria depende do fluxo com armazenamento licenciado.

## Alertas

| Sinal | Regra inicial |
| --- | --- |
| Saldo insuficiente ou abaixo da reserva | Evento `provider_insufficient_balance` ou `provider_balance_low` > 0 em 10 minutos. Conferir saldo observado e reserva antes de retomar. |
| Orçamento diário ou mensal | Comparar valor e contagem da consulta de reservas com os quatro tetos `VEHICLE_PREVIEW_DAILY_LIMIT_CENTS`, `VEHICLE_PREVIEW_MONTHLY_LIMIT_CENTS`, `VEHICLE_PREVIEW_DAILY_LIMIT_CALLS` e `VEHICLE_PREVIEW_MONTHLY_LIMIT_CALLS`. Avisar a partir de 80% de qualquer teto. Avaliar separadamente os períodos UTC. |
| Aumento de chamadas ou de falhas externas | Comparar janela de 15 minutos com a mediana das janelas equivalentes dos últimos sete dias. Começar com volume acima do dobro da mediana ou 20% de falhas com pelo menos dez chamadas. |
| Falta de entrega | Pedidos pagos e sem relatório após 30 minutos > 0. Usar a consulta SQL para incluir compradores que recusaram analytics. |
| Falhas recorrentes de geração | Três falhas de geração em 30 minutos na coorte consentida. Complementar com fiscalização operacional dos jobs em revisão. |

Usar a automação de alertas do PostHog somente se disponível no plano já contratado. As regras SQL são a alternativa para o monitoramento autorizado do PostgreSQL. Nenhum projeto, painel remoto ou notificação foi criado durante a implementação offline. A API atual dos fornecedores não oferece uma fonte única verificada para importar automaticamente recargas, conciliações e estornos. Estes eventos só devem partir do ledger após uma integração ou entrada verificável estar autorizada. O PostHog é best effort e o PostgreSQL mantém a fonte de verdade.

Referência do transporte [Capture API](https://posthog.com/docs/api/capture).

## Consultas e critérios para os cartões

- O [SQL dos painéis](../scripts/analytics/dashboards.sql) discrimina reservas, custos incertos e custos confirmados. Conta como tarifada a chamada com valor positivo e confirmação explícita. Exibe requests por grupo como contagem não aditiva, pois uma chamada pode incluir vários grupos. A série mensal de contribuição combina recebimentos líquidos de estornos e exposição do ledger registrada no mês. Exclui taxas, despesas fixas e custos ainda ausentes do ledger. Trate-a como estimativa antes de taxas.
- O [SQL dos alertas](../scripts/analytics/alerts.sql) devolve apenas sinais em alerta. Execute via `psql` com papel somente leitura e forneça os quatro valores como parâmetros numéricos usando `-v daily_cents=… -v daily_calls=… -v monthly_cents=… -v monthly_calls=…`. O sinal de saldo abaixo da reserva usa `provider_balance_low` no PostHog e deve ser conferido com a observação de saldo e os compromissos registrados.
- No painel do PostHog, crie tendências separadas para `cache_hit` e `cache_miss`, percentil de `durationMs` por fornecedor, volume de `provider_request_failed` por `reason` e soma de `avoidedCostCents` para economia estimada. Acrescente detalhamento por `groups` para os grupos permitidos. Para continuidade das séries, use os eventos antigos de CTA somente para períodos anteriores ao `report_cta_clicked`.

## Eventos de segurança da segunda rodada

O servidor acrescenta `application: placa-car` (string constante) a toda captura. O valor é controlado pelo servidor e independente do projeto PostHog usado.

| Evento | Origem | Momento de emissão | Propriedades | Tipos | Finalidade |
|---|---|---|---|---|---|
| `otp_validation_failed` | Backend | Verificação rejeitada | `reason` | string enumerada | Tendência de falhas |
| `authorization_denied` | Backend | Pedido indisponível para a sessão | `endpoint`, `reason` | strings enumeradas | Acompanhar bloqueios de acesso |
| `provider_circuit_breaker_opened` | Backend | Prévia bloqueada por circuito aberto | `provider`, `endpoint`, `environment`, `reason` | strings enumeradas | Detectar indisponibilidade operacional |
| `rate_limit_exceeded` | Backend | Admissão da prévia recusa concorrência | `provider`, `endpoint`, `environment`, `reason` | strings enumeradas | Observar backpressure |

A lista de permissões remove placa, e-mail, OTP, tokens e payload bruto. Falhas no envio são absorvidas. A instrumentação é a parte do Placa Car. A administração do projeto compartilhado cabe ao responsável.
