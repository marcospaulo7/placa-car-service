# Roadmap — 2026-12-09

Release inicial implantado no Railway em 2026-12-09, com demonstração usada enquanto a consulta real estiver indisponível. Os estados distinguem implementação de validação. Os commits e comandos executados constam no HANDOFF.md.

## Remodelação da jornada

| Item | Status | Ação necessária |
|---|---|---|
| Página de consulta, categorias bloqueadas e planos | Implementado | Validada com respostas simuladas a 375 e 1440 px. Capturar feedback quando V1 for autorizada. |
| Identificação por API Placas | Parcial | Adaptador e contrato implementados. Confirmar tarifa, cobrança em falhas, licença e cache no contrato da conta. |
| Turnstile e limites | Parcial | Código e testes offline concluídos. Configurar widget e origem confiável, sem credenciais compartilhadas com o Personal SaaS. |
| Reserva independente da prévia | Implementado | Aprovar limites diários e mensais e manter a prévia desligada até então. |
| Checkout V1, OTP e Minhas Consultas | Parcial | Confirmar remetente Resend e cobertura/custo/licença do Procedência antes da abertura. Pedidos antigos seguem acessíveis. |
| Métricas internas | Implementado | Configurar acesso privado se for usado no acompanhamento. |
| Deploy de código | Implementado | Railway segue `release/commercial-v1`. Backend `cb6f95b` e frontend `128ae14`. |
| Liberação comercial | Pendente | Seguir checklist em [UX_REDESIGN.md](UX_REDESIGN.md). As flags da V1 estão desligadas. |

## Ondas de entrega

| Onda | Execução | Critério de conclusão |
|---|---|---|
| 1. Fechar o relatório · Implementado | Identificar o veículo com os dados salvos e oferecer impressão e PDF no relatório privado e na demonstração. | Identificação e estados de cobertura preservados na impressão, sem nova consulta à Placadata. |
| 2. Configurar pagamento e entrega · Parcial | Usar o Mercado Pago em produção conforme decisão do responsável. Conferir remetente e configuração do Resend. O disparo privado do worker consta no handoff. | Pagamento, entrega e worker configurados no Railway existente, com checkout público fechado. |
| 3. Fechar as regras do Procedência · Parcial | Confirmar cobertura, licença e teto da Placadata. Conferir tarifa e margem de R$ 12,90. Aprovar termos, privacidade, cancelamento, suporte e retenção. | Oferta aprovada com preço, dados entregues, política de indisponibilidade e regras de atendimento. |
| 4. Liberar somente o Procedência · Adiado | Quando autorizada a validação, acompanhar o primeiro pedido autorizado em produção, incluindo webhook, relatório, entrega e recuperação. Após aprovação, liberar apenas Procedência e preparar pausa de vendas. | Fluxo confirmado de ponta a ponta e abertura autorizada. |
| 5. Fechar o Completo · Parcial | Definir diferenciais, validar ficha técnica e FIPE da versão correta ou detalhes adicionais licenciados. Confirmar fornecedor, custo e preço, com R$ 29,90 como referência. | Complementos verificáveis ou revisão quando faltarem dados. Ativação somente com aprovação. |
| 6. Entregar os adicionais, um por vez · Parcial | Começar pelo recall CredPro. Avaliar Renajud e fotos de leilão separadamente. Fechar custo, licença, preço e autorização do comprador por adicional. | Cada adicional tem oferta, consulta e apresentação completas, com custo aprovado e sem cobrança automática. |
| 7. Liberar comparação de preços anunciados · Parcial | Configurar Reef API, confirmar custo e licença dos anúncios da Webmotors e garantir equivalência de versão e ano. | Mediana, faixa e diferença para a FIPE com cinco anúncios comparáveis e distintos. Com amostra insuficiente, exibir indisponibilidade. |

## Consulta avulsa sem e-mail

O produto público usa o fluxo real. As rotas de demonstração e simulação foram removidas.

| Item | Status | Ação restante |
|---|---|---|
| Pedido sem conta, acompanhamento e histórico por navegador | Implementado | Conferir no fluxo publicado antes da liberação comercial. Prazo de 30 dias contado da criação do pedido. |
| Recuperação por código | Implementado | Código exibido antes do pagamento. Abre somente o pedido correspondente e não vincula o navegador. Sem recuperação manual nesta versão. |
| Básica de R$ 1,90, descontos e upgrade | Implementado | Básica de R$ 1,90 publicada, com teto diário de R$ 5,00. Preço gravado no pedido a partir de `products.price_cents`. |
| Execução paga e entrega na tela | Parcial | Worker processa a fila sem Resend. Worker ativo e webhook confirmado pelo responsável. Falta acompanhar o primeiro pedido real. |

## Backlog geral

| Item | Status | Ação necessária |
|---|---|---|
| 1 Vehicle adapters | Parcial | Placadata simples validada pelo responsável. CredPro opcional para identificação/FIPE e histórico implementada, com homologação conjunta pendente. |
| 2 Lookup endpoints | Implementado | Consulta simples pública autorizada, com Placadata e cota acumulada. Checkout continua restrito. |
| 3 FIPE/technical/market | Parcial | Cota acumulada compartilhada no código, FIPE sem referência conflitante e anúncios deduplicados. Confirmar equivalência de versões e validar transações. |
| 4 Partial refunds | Implementado | Estornos e duplicidade suspendem elegibilidade e trabalhos pendentes. Classificação testada offline. Migração 010 e transições em banco por validar. |
| 5 Commercial frontend | Implementado | Fluxo simulado navegável publicado. Checkout real continua sujeito às flags de liberação e à configuração dos provedores. |
| 6 Report recovery | Implementado | Reenvio pelo e-mail do pedido sem sessão, resposta genérica e preservação do link original. Migração 009 por validar. |
| 7 Async executor | Parcial | Disparo privado do worker preparado e evidência totalmente indisponível encaminhada à revisão. Agendamento e homologação pendentes. |
| 8 Email recovery | Implementado | Fila de e-mail usa chave estável por envio, até quatro tentativas em uma hora. Confirmar janela de idempotência do provedor. |
| 9 UI | Implementado | Relatório exibe detalhes verificáveis e recall opcional. Acompanhamento separa pagamento, geração e envio. |
| 10 SEO | Implementado | Layout, robots e sitemap usam a mesma regra. Demonstração e páginas privadas ficam fora da indexação. Liberação depende de autorização. |
| 11 Security | Parcial | Limites em bytes no BFF, bloqueio de redirecionamentos e revisão dos gates. Validar ingressos confiáveis, configuração e fluxos integrados. |
| 12 Idempotency/concurrency/cost | Parcial | Reserva única por job e proteção contra repetição implementadas. Concorrência em banco e conciliação em ambiente autorizado por validar. |
| 13 LGPD | Parcial | Retenção remove o mesmo lote de relatórios e dados de entrega. Aprovar regras para pedidos, consultas vinculadas, backups e direitos dos titulares. |
| 14 Build/typecheck | Implementado | Build e TypeScript passaram nos dois repositórios com Node 24 e lockfiles npm. |
| 15 Unit tests | Parcial | 20 testes offline no backend e 8 no frontend na revisão local desta etapa. Fluxo comercial completo segue adiado. |
| 16 Integration tests | Adiado | O responsável descartou o uso de sandbox do Mercado Pago. Qualquer validação futura de pedido em produção exige autorização. |
| 17 E2E tests | Parcial | Fluxo e falhas de Procedência passaram em PostgreSQL local com provedores simulados. Homologação dos provedores reais pendente. |
| 18 Vendors/contracts | Bloqueado | Aguardar contratos ou amostras aprovadas, preços, cobertura, semântica dos campos e direitos de uso. |
| 19 Vehicle credentials | Parcial | Chave Placadata cadastrada pelo responsável. Custo de 95 centavos configurado. Nenhuma chamada real nesta etapa. |
| 20 MP placeholders | Parcial | Nomes MP_ACCESS_TOKEN e MP_WEBHOOK_SECRET presentes no Railway. Valores e ambiente da conta seguem sem validação. |
| 21 MP collector ID | Bloqueado | Variável presente. O responsável informou uso das configurações de produção. |
| 22 Resend | Parcial | Variáveis presentes. Confirmar remetente autorizado e configuração no painel. |
| 23 Security env | Bloqueado | Responsável deve substituir os valores provisórios de OWNER_LOOKUP_TOKEN e REQUEST_GUARD_SECRET no backend. |
| 24 Terms/privacy | Parcial | Minutas existentes aguardam revisão do responsável, canal de titular e política final de retenção. |
| 25 Margin | Parcial | Regras por plano e adicionais registradas. Aguardar custos, cobertura, condições contratuais e taxas reais. |
| 26 Branch consolidation | Parcial | Railway segue as branches de desenvolvimento, sem commit fixado. Consolidação de release segue pendente. |
| 27 Deploy | Implementado | Deploy automático por push nas duas branches de desenvolvimento. Histórico no HANDOFF.md. |
| 28 Public domain | Adiado | O frontend usa o domínio Railway existente. O backend permanece privado. Domínio personalizado é uma etapa separada. |
| 29 Live enablement | Bloqueado | Pré-check e roteiro de liberação publicados. Falta homologação real dos provedores, worker e autorização comercial. |
| 30 Production validation | Parcial | HTTP 200 na página privada e HTTP 403 sem acesso válido em produção. Consulta real aguarda o responsável. |

## Fechamento da versão comercial

| Entrega | Status | Próximo marco |
|---|---|---|
| Catálogo Gratuito e Completo | Implementado em código | Publicar e verificar catálogo efetivo e controles de disponibilidade. |
| Prévia Placadata e alternativa API Placas | Parcial | Confirmar exibição comercial, saldo operacional conciliado, limite mensal e configuração Turnstile/BFF. |
| Relatório Completo de R$ 12,90 | Parcial | Confirmar cobertura e licença da Placadata, tarifa combinada e saldo para entrega. Ativar a oferta somente após essas verificações. |
| Histórico e autenticação | Implementado | Preservar OTP e acesso aos pedidos existentes no corte. |
| Cache de prévias | Bloqueado | Exigir autorização de armazenamento e reutilização do fornecedor. |

Publicação verificada em 2026-12-14 com backend `0ef9faa` e frontend `54c7e64`. Catálogo novo publicado, Gratuito e Completo pausados pelos pré-requisitos registrados acima. Histórico por e-mail continua liberado.

- Plano consolidado, incremento inicial implementado. Capabilities público, limite mensal de R$ 30,00 e tratamento conservador de HTTP 402. Pendentes: CredPro sandbox, persistência e cache licenciados, novo catálogo de três planos e observabilidade PostHog.

## Catálogo consolidado

| Entrega | Estado | Próxima dependência |
|---|---|---|
| Gratuito, Técnico e Completo | Implementado para publicação controlada | Liberar somente após verificações de origem, saldo, licença e preço. Os pedidos anteriores mantêm os SKUs existentes. |
| Discovery CredPro | Preparado e validado offline | Configurar chave privada de teste e validar fixtures do fornecedor. A operação live segue desligada. |
| Persistência e cache por licença | Preparado | Confirmar aprovação de armazenamento, reutilização e TTL por categoria. |
| Cotas e saldo | Implementado para a prévia | Conciliar saldo real e custo confirmado para reservar duas operações pagas. |
| Observabilidade | Preparada | Configurar projeto PostHog e aprovar envio, dashboards e alertas. |

- Minhas Consultas usa exclusivamente o e-mail verificado para pedidos avulsos. A entrada de código antigo foi removida. Pedidos sem vínculo com e-mail não aparecem no novo histórico.

- Técnico: worker e geração privada implementados e validados com pagamento, saldo e concorrência simulados. Compra pública continua bloqueada. Completo depende de discovery CredPro, adaptador live e validação dos contratos. Observabilidade possui eventos e consultas locais, implantação PostHog depende do projeto externo.

- Catálogo CredPro Sandbox autenticado e lote fictício retomável preparado. Executar lote em sessão avulsa do serviço. Controle financeiro PostgreSQL e checkout Técnico preparados para publicação com as vendas fechadas. Validar Turnstile real, licença e saldo da Placadata antes de liberar a prévia. PostHog aguarda projeto próprio.

- Saldo informado de R$ 25,00 preparado para registro idempotente no PostgreSQL e cache de identificação autorizado. Validações ao vivo do Gratuito e das pesquisas CredPro seguem dependentes de execução avulsa. Proposta comercial por cenários registrada.

- Hardening de payload, OTP, webhook, concorrência de prévia e cabeçalhos verificado offline. Permanecem pendentes WAF e testes de borda, revisão dos papéis PostgreSQL e restauração, CSP de scripts e observabilidade remota. Ver `SECURITY.md`.

- Segunda rodada implementada e testada offline. Pendentes de verificação operacional: Turnstile no domínio real, configuração de borda e papéis e backups no PostgreSQL de produção. As validações dos fornecedores aguardam sessão avulsa autorizada.

- Validação final da consulta na home com acesso inicial restrito, chamada única sob reserva e liberação automática após confirmar o cache. Diagnóstico anterior removido. Migrações 034 e 035 preparam preço de identificação e evidência da validação.

### Remodelação da prévia e conversão

A prévia gratuita apresenta placa, marca, modelo e ano-modelo. As linhas bloqueadas indicam o plano correspondente e levam à oferta na mesma página, sem consultar fornecedores. Não há ativos autorizados no contrato público para mostrar imagens ou logos. O checkout usa o preço oficial e mantém os controles de disponibilidade existentes.

A instrumentação acrescenta `field` e `cta_source` aos eventos existentes. Os eventos server-side `checkout_started` e `payment_approved` podem conter `first_cta_field` e `last_cta_field` quando há consentimento. O mesmo pedido conserva uma única atribuição para comparar primeiro e último clique sem duplicar a receita. Aplicar a migration 036 antes de publicar o frontend. Para rollback, reverter os serviços e conservar a coluna aditiva.

Validação local: 75 testes do backend e 8 do frontend, builds, typecheck e Chromium com mocks a 360 px e 1280 px. Nenhuma chamada tarifada.

### Operação comercial — 2026-12-17
| Item | Status | Ação restante |
|---|---|---|
| Painel administrativo agregado | Implementado | Validar autenticação, SQL, integração e ativar flag com segredo exclusivo |
| Sinais operacionais e custos | Parcial | Conciliação de taxas, testes de alertas e decisão sobre notificações push |
| Recuperação de pedidos | Parcial | Worker existente preservado; reprocessamento manual requer prova de cobrança e auditoria |
| Atendimento, exemplo, comparação e feedback | Implementado | Configurar contato, validar frontend e eventos com consentimento |
| E-mail transacional HTML | Implementado | Testar transporte simulado e revisar entrega |
| Termos e privacidade | Pendente | Identidade e revisão ao operador |

Ver docs/OPERATIONS.md. Sem publicação ou liberação comercial.

### Incremento de implementação — 2026-12-18
| Entrega | Status de implementação | Validação separada |
|---|---|---|
| Adaptador CredPro live (catálogo, criação, polling, projeção de evidências e contabilização) | Implementado | Não executada nesta rodada |
| Controle de pagamento duplicado na autorização de componentes comerciais | Implementado | Não executada nesta rodada |
| Triagem agregada de jobs em revisão no painel | Implementado | Não executada nesta rodada |
| Histórico: checkout, snapshot imutável de itens e custos por fornecedor, worker integrado e entrega | Parcial | Não iniciar aceite até concluir o encadeamento |
| Recuperação administrativa com escrita | Pendente | Exige autorização forte, auditoria e reconciliação segura; não há retry genérico |
| Termos e privacidade | Pendente | Identificação jurídica e conteúdo final do operador |

Validação, ativação comercial e publicação são etapas distintas; ausência de teste não torna uma funcionalidade implementada parcial.

### Histórico do Veículo — implementação 2026-12-18
| Entrega | Implementação | Próxima etapa |
|---|---|---|
| Catálogo, checkout, preço do servidor e OTP | Implementado | Aprovar preço e configurar gates |
| Composição contratada, reserva por fornecedor, ledger e migração 038 | Implementado | Aplicar migração e cadastrar preços/saldo conciliado |
| Worker com Placadata e CredPro, polling, revisão e publicação privada | Implementado | Validar em etapa separada |
| Histórico em Minhas Consultas, evidências e impressão/PDF | Implementado | Validar em etapa separada |

Sem ativação de vendas, testes, build, deploy ou tráfego externo. O preço de R$ 39,90 no cadastro inicial continua provisório e inativo.

### Abertura do Raio-X

A migration 037 prepara o Raio-X de R$ 12,90 com os grupos Placadata placa e ficha, com teto de R$ 0,60. O checkout exige configuração de produção, orçamento, saldo e worker com heartbeat. O Completo ainda não tem checkout público nem worker de entrega conectado. Validação local com 75 testes unitários, build e typecheck.

### Consolidação de release — 2026-12-18
Merge autorizado da feature de operações com a liberação do Raio-X. Preservada a migração 037_technical_launch.sql e renumerada a migração do Histórico para 038_full_order_quotes.sql. O checkout do Histórico já está conectado em código, mas segue fechado por configuração e produto inativo. Raio-X mantém preço e limites existentes. Não há alteração de variáveis, preços ou credenciais, nem consulta tarifada. Validação funcional fica para o responsável; deploy será acompanhado no Railway.
