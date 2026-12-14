# Remodelação da jornada do Placa Car

Data: 2026-12-10. Escopo: planejamento anterior à implementação. Bases revisadas: backend `beca909`, frontend `fdc7721`. Consultar AGENTS.md, PROJECT_CONTEXT.md, ARCHITECTURE.md, ROADMAP.md e HANDOFF.md nos dois repositórios. Os registros antigos sobre demonstração e disponibilidade representam etapas anteriores.

## Ponto de partida e referências

- Produção oferece somente a Básica a R$ 1,90. A consulta pública gratuita foi desligada, e as rotas de demonstração foram removidas. O checkout avulso usa cookie, acesso por código de pedido e reserva diária de custos antes de criar a preferência. O webhook reconcilia o pagamento e a fila entrega o resultado em Minhas consultas. O teto autorizado é R$ 5,00 por dia sobre o saldo existente.
- A página pública do [Detetive Veicular](https://detetiveveicular.com) dá destaque ao campo de placa, repete CTAs junto às ofertas e esclarece cobertura, entrega e pagamento em perguntas frequentes. Adotar a clareza comercial, a hierarquia e a progressão de informação com identidade visual própria do Placa Car. Nenhuma placa foi submetida à referência.
- O Personal MVP foi consultado em leitura para organização de páginas, componentes de formulário, variantes CVA, tokens semânticos e composição de componentes cliente em páginas de servidor. Reaproveitar as primitivas públicas e os componentes que já existem no Placa Car. Código e ativos do Personal MVP permanecem no projeto de origem.

## Jornada desejada

1. **Identificação na mesma página.** Formulário com placa, validação e estado de carregamento. Exibir placa, marca, modelo e ano-modelo quando disponíveis em fonte elegível. Em ausência, sem cobertura ou indisponibilidade, explicar o estado e indicar a próxima ação disponível no catálogo. O formulário funciona em celular, teclado e leitor de tela.
2. **Informações bloqueadas.** Mostrar tópicos por plano e a indicação de bloqueio. Limitar o retorno público ao DTO de identificação. O navegador não recebe registros, totais, detalhes nem valores de histórico ou FIPE bloqueados. Consultar esses dados após pagamento confirmado e autorização de cobertura.
3. **Desbloqueio e planos.** CTA leva à seção de planos na mesma página, com foco no título, placa preservada e preço/estado vindos do catálogo. Exibir ofertas futuras como indisponíveis. Preservar seleção, loading, falha e recuperação de estado. Preço final, upgrade e descontos são calculados no backend e gravados no pedido.
4. **Checkout por e-mail.** Validar o e-mail com código de uso único antes de criar a preferência. Exibir placa, plano e total autorizado antes do redirecionamento ao Mercado Pago. O e-mail do pagador no provedor não comprova domínio do endereço cadastrado no Placa Car. O retorno mostra acompanhamento e depende da conciliação.
5. **Minhas Consultas.** Reutilizar a mesma autenticação por e-mail, sem senha. Exibir pedidos da sessão autenticada com estados de pagamento, processamento, entrega, revisão, expiração e estorno. Para compras novas, dispensar código permanente. Disponibilizar impressão/PDF do relatório autorizado e saída para aparelho compartilhado. Preservar a janela de 30 dias a partir da criação do pedido.

## Contratos e invariantes técnicos

| Área | Proposta |
|---|---|
| Identificação | Rota e flag próprias. Resposta tipada para identificado, ausente, indisponível e limite atingido. Validar placa e escopo antes de resolver o adaptador. Reaproveitar snapshot recente da versão apropriada apenas quando a licença, a proveniência e a política de retenção permitirem. Deduplicar por placa normalizada, provedor e escopo antes de uma chamada tarifada. |
| Custos | Sem custo adicional antes de autorização explícita. Uma busca sem snapshot usa somente capacidade aprovada e reservada atomicamente, contabilizando custo realizado, pendente ou incerto. Avaliar subcota dentro do teto aprovado para proteger vendas já reservadas. Aplicar limites por navegador, placa e origem confiável, além do limite global. Nunca repetir débito ambíguo, recarregar créditos ou buscar automaticamente outro fornecedor. Preservar o fluxo da Básica quando a prévia estiver indisponível. |
| Pedidos e conciliação | Usar o catálogo e o checkout existente com e-mail verificado no servidor. Vincular titular, placa, produto e oferta à idempotência. Preservar reserva antes da preferência, validade de 30 minutos e margem atual para notificações tardias, assinatura do webhook, verificação de conta, moeda, valor e referência, transação de conciliação e unicidade da fila. Um snapshot de identificação só evita nova consulta se for elegível para entregar o produto comprado. |
| Código e sessão | Começar com OTP e deixar Magic Link para uma evolução opcional. Código aleatório de uso único, validade inicial proposta de 10 minutos, tentativas limitadas e validação/consumo atômicos. Guardar prova com HMAC e segredo dedicado. Em eventual fila, manter conteúdo cifrado ou derivação segura de curta duração. Aplicar limites de tentativa e envio por e-mail, origem confiável, sessão e globalmente. Respostas genéricas para evitar enumeração. Sessão opaca, revogável e expirada no servidor, com cookie HttpOnly, Secure e SameSite no BFF. Códigos, e-mails e tokens fora de logs, URLs e cache. |
| Entrega e acesso | Reutilizar o contrato de e-mail por porta/adaptador, com operador e remetente verificados. Enviar código de autenticação, com idempotência de entrega e retenção curta. Relatórios ficam na área autenticada. Autorizar cada leitura pelo titular, estado e validade do pedido. Resultados estornados ou revogados perdem acesso. |
| Migração | Migração aditiva com modo de acesso explícito. Hoje o `guest_access_hash` também participa da seleção de jobs, orçamento, expiração e acesso ao relatório. Separar essas responsabilidades sem abrir acesso cruzado ou retirar direitos dos pedidos antigos. Eventual vínculo de compra anônima exige prova de posse anterior mais OTP do endereço novo. Placa e identificador de pedido são insuficientes para vincular compras. |

O frontend compõe rotas em `app/` e componentes de domínio em `features/`. Separar o componente atual de pedido em formulário, confirmação, acompanhamento e histórico. Reusar PlateInput, VehiclePlate, Card, Button, Input, ReportDocument e ReportEvidence. O BFF mantém origem, tamanho de corpo, rede privada, no-store e proteção de páginas privadas. A apresentação de status usa uma única regra com precedência de estorno e revisão. Estado de carregamento e erro devem ser distintos de lista vazia.

## Entregas e dependências

| Fase | Trabalho em paralelo | Critério de conclusão |
|---|---|---|
| 0. Planejamento | Revisão backend, frontend e referência pública. | Plano versionado nos dois repositórios antes do código de remodelação. |
| 1. Contratos e base | Backend define DTOs, política de prévia, orçamento e migração. Frontend prepara layout responsivo com placa, bloqueios, navegação de planos e estados de falha. | Contratos e componentes acoplados apenas em suas interfaces. Nenhuma rota de demonstração pública. |
| 2. Autenticação e compra | Backend implementa OTP/sessão e evolui pedido sem duplicar conciliação. Frontend integra verificação, resumo, checkout e acompanhamento. | E-mail comprovado antes de criar pedido, repetição segura, preço e capacidade validados no servidor. |
| 3. Área do comprador | Frontend e backend integram listagem, detalhe, logout e compatibilidade legada. | Cliente autenticado vê apenas seus pedidos e acessa relatório vigente. Fluxos antigo e novo respeitam as janelas vendidas. |
| 4. Validação e liberação | Compilação estática, revisão de segurança e custos e checklist visual. | Cenários de isolamento de titularidade, OTP inválido/expirado, concorrência de orçamento, repetição de webhook, estorno, expiração e falha do fornecedor revisados. Fluxos funcionais e validações externas somente com autorização apropriada. |

As frentes de frontend e backend podem usar worktrees independentes após firmar os contratos. Integrar migrações antes de ativar clientes dependentes. Usar flags desligadas por padrão para prévia tarifada, checkout por e-mail e Minhas Consultas autenticada. Definir reversão que preserve pedidos criados durante a liberação e o recebimento de webhooks. Commits de planejamento ficam em `docs/ux-redesign`, fora das branches acompanhadas pelo Railway.

## Decisões antes da abertura

- Confirmar se a identificação inicial pode usar créditos em buscas sem dados reaproveitáveis e qual parcela do teto poderá consumir. Até essa decisão, novas chamadas de prévia ficam desativadas.
- Confirmar provedor transacional, remetente validado, cota de autenticação e configuração de segredos. OTP é a proposta inicial. O envio de mensagens reais precisa de autorização.
- Confirmar condições comerciais e licenças por categoria e plano, política de privacidade, retenção do endereço e atendimento. Procedência, Completo, Recall, Renajud, fotos e comparação de preços conservam seus limites e liberações próprias.

A revisão estática deste plano não verifica serviços de pagamento, fornecedores ou envio de e-mail. A publicação do documento não representa liberação comercial.


## Implementação preparada — 2026-12-10

- **Prévia:** `POST /api/v1/vehicle-preview` no backend privado, com BFF no frontend. Identificação mínima, limites globais e por navegador e reserva sob a trava compartilhada com checkout e worker. O snapshot por placa normalizada expira. O worker integrado limpa conteúdo expirado, preservando o registro monetário. A prévia tem subcota desativada enquanto não houver aprovação e depende de confirmação de uma origem confiável para limitação no ingresso.
- **E-mail:** `POST /api/v1/email-auth` atende emissão, verificação, consulta de sessão e logout. OTP de seis dígitos, 10 minutos e cinco tentativas por desafio. Sessão opaca de 12 horas. O envio usa o adaptador transacional com chave de idempotência e limites por endereço, navegador e globais. A entrega do OTP é direta nesta versão e o código não é persistido em texto aberto. A limpeza de dados transitórios usa o worker integrado enquanto ativo.
- **Pedidos e acesso:** as migrações 015 a 017 são aditivas. Novos pedidos vinculados a e-mail dispensam código permanente visível. O checkout usa a sessão verificada e preserva o catálogo, a reserva e o webhook existentes. Compras antigas continuam acessíveis com o navegador ou código anterior. Nenhuma vinculação automática de pedidos anônimos a e-mails.
- **Ativação:** as funcionalidades ficam desligadas por padrão. Confirmar remetente e credenciais do adaptador, capacidade de prévia, licença e oferta a desbloquear. Hoje a Básica entrega a mesma identidade mínima exibida na prévia. Antes de abrir a prévia ao público, a oferta deve explicitar o valor adicional disponível e distinguir os planos inativos.
- **Pausa:** desativar as flags de novas compras ou prévia sem remover a autenticação de compradores existentes. Preservar webhook, worker, acesso a pedidos já vendidos e a rotina de limpeza enquanto houver registros com validade pendente.

Alterações versionadas em `feature/ux-redesign`, fora do deploy automático. Os caminhos de produção continuam sujeitos às flags vigentes.

## Decisões comerciais confirmadas

- Na jornada remodelada, a identificação inicial será gratuita e o Procedência será a oferta paga de desbloqueio após sua liberação. A Básica vigente continua em produção até a transição.
- A prévia exige fonte com custo zero para o Placa Car e autorização de uso comercial. O adaptador tarifado da Placadata permanece desligado para prévia. Nenhum fallback pago deve ser usado. Falta identificar a API gratuita, confirmar cobertura, franquia, termos e ausência de cobrança excedente.
- O responsável informou que o remetente pretendido já está ativo no Resend. Configurar o remetente no ambiente privado de lançamento e verificar configuração de autenticação separadamente, sem salvar endereço ou chave no Git.

## V1 comercial — decisão posterior

Esta etapa substitui o requisito anterior de custo zero para o fornecedor por identificação gratuita para o usuário com subsídio limitado e aprovação explícita antes de ativar. A API Placas é a candidata preferencial. Os R$ 0,03 por consulta são referência a confirmar. O orçamento proposto é independente das consultas pagas, com R$ 3,00 e 100 chamadas por dia e R$ 90,00 e 3.000 chamadas por mês. Nenhuma recarga automática.

A validação Turnstile precede a identificação pública. O BFF autentica os metadados encaminhados ao backend; somente uma origem de IP sobrescrita por ingresso confiável pode alimentar os limites. Limites de navegador, IP, fornecedor e orçamento são configuráveis. Cache e exposição de dados dependem da licença do fornecedor.

No novo modo, a seção de planos lista apenas Procedência quando liberado. O modo preserva o checkout anterior durante a transição, e a autenticação por e-mail continua disponível para pedidos já vinculados mesmo quando novas vendas forem pausadas. A prévia e o checkout têm controles independentes para que o fim do orçamento gratuito preserve compras pagas.

A implementação e a validação offline usam branches isoladas. O deploy de código foi autorizado ao final. O deploy não ativa flags comerciais, gasto de prévia, envio de e-mail ou contratação. As branches em uso no Railway não recebem pushes durante a implementação.


### Contrato da API Placas

A documentação oficial descreve `GET https://wdapi2.com.br/v3/basico/{placa}` com token Bearer. O sucesso inclui `basico.error` e `basico.dados`. O adaptador exige identidade coerente com a placa pedida e mapeia marca, modelo, ano-modelo e os campos opcionais cor, combustível, município e UF. Nunca encaminha a resposta bruta. A ausência documentada usa HTTP 404 e código `placa_nao_encontrada`. Respostas incertas não liberam reserva nem causam fallback ou retry automático.

A documentação mostra exemplos com três centavos. Isso não comprova tarifa da conta, cobrança de 404 ou ausência de mensalidade em qualquer contrato. Os termos permitem integração nos limites contratados e exigem autorização para revenda ou redistribuição em larga escala. Confirmar exibição pública, cache e retenção dos campos selecionados antes de habilitar. [Documentação](https://apiplacas.com.br/documentacao) · [Termos](https://apiplacas.com.br/termos)

### Configuração de ativação e rollback

| Camada | Configuração e operação |
|---|---|
| Cloudflare Turnstile | Criar widget dedicado com modo Managed. No painel, incluir o hostname exato do frontend Placa Car, sem esquema ou caminho. Na aplicação, usar action `vehicle_preview` e verificar sucesso, action e hostname no Siteverify. O padrão de widget explícito, reset, callbacks e validação servidor foi revisado no Personal SaaS em leitura. Usar chaves de teste apenas em ambiente offline com transporte simulado. |
| Backend de prévia | `VEHICLE_PREVIEW_ENABLED`, `API_PLACAS_COMMERCIAL_APPROVED`, `API_PLACAS_TOKEN` e `API_PLACAS_LOOKUP_COST_CENTS`. A aprovação deve abranger o produto básico, exibição pública e tarifa máxima. Configurar `VEHICLE_PREVIEW_TURNSTILE_SITE_KEY` (pública), `VEHICLE_PREVIEW_TURNSTILE_SECRET` e `VEHICLE_PREVIEW_TURNSTILE_HOSTNAME`. |
| BFF e ingresso | Usar o mesmo `VEHICLE_PREVIEW_BFF_SECRET` aleatório de pelo menos 32 bytes nos serviços frontend e backend, exclusivamente no servidor. No frontend configure `VEHICLE_PREVIEW_TRUSTED_IP_HEADER` apenas após comprovar qual cabeçalho é sobrescrito de maneira confiável pelo ingresso em **todos** os caminhos, inclusive o domínio padrão. A aplicação recusa campos ausentes e listas de IP. A assinatura cobre timestamp, sessão, IP, placa e token. |
| Orçamento | `VEHICLE_PREVIEW_DAILY_LIMIT_CENTS` e `VEHICLE_PREVIEW_MONTHLY_LIMIT_CENTS` permanecem vazios até aprovação. Proposta: `300` e `9000`, com `VEHICLE_PREVIEW_DAILY_LIMIT_CALLS=100` e `VEHICLE_PREVIEW_MONTHLY_LIMIT_CALLS=3000`. Os limites em centavos e chamadas são independentes e usam UTC. Limites de abuso: `VEHICLE_PREVIEW_BROWSER_HOURLY_LIMIT=5`, `VEHICLE_PREVIEW_IP_HOURLY_LIMIT=5` e `VEHICLE_PREVIEW_GLOBAL_MINUTE_LIMIT=60`. |
| Cache | `API_PLACAS_CACHE_APPROVED=false` até permissão expressa. Ajustar `VEHICLE_PREVIEW_CACHE_TTL_SECONDS` e `VEHICLE_PREVIEW_NEGATIVE_CACHE_TTL_SECONDS` conforme o contrato. O cache é uma projeção reduzida. A retenção de reservas financeiras independe do TTL. Resultados incertos continuam contabilizados. |
| Autenticação | `EMAIL_AUTH_ENABLED`, `EMAIL_AUTH_SECRET`, `EMAIL_AUTH_DAILY_LIMIT`, remetente verificado e credencial Resend existente. Verificar autorização de envio e SPF/DKIM pelo painel. O backend exige e-mail verificado para V1 e a área autenticada consulta o mesmo pedido. |
| Checkout | `GUEST_COMMERCIAL_V1_ENABLED` e `GUEST_COMMERCIAL_V1_HISTORY_APPROVED` são opt-ins, junto a `GUEST_EMAIL_CHECKOUT_ENABLED` e `GUEST_HISTORY_CHECKOUT_ENABLED`. Além disso, Procedência deve estar ativo no catálogo e ter cobertura, preço, licença e custo aprovados. Nenhum preço é alterado pelas migrações da V1. |
| Métricas | `GET /api/internal/metrics?days=7` no backend privado, autenticado por bearer `COMMERCE_METRICS_SECRET`. Janela de 1 a 30 dias. Retorna contadores agregados, reservas, atribuição de conversão e contribuição estimada antes de taxas e impostos. Custo reservado inclui resultados ambíguos. Valores não substituem conciliação do extrato dos provedores. |
| Pausa e rollback | Desabilitar `VEHICLE_PREVIEW_ENABLED` para interromper novas prévias, preservando checkout pago. Para pausar V1, desligar `GUEST_COMMERCIAL_V1_ENABLED` ou a liberação comercial. Manter webhook, worker, migrações aditivas e acesso de e-mail de quem já comprou. Após emitir pedidos V1, usar flags para reversão, preservando o backend capaz de lê-los. |

As contas de fornecedor, os segredos e as flags novas deverão ser configurados separadamente do deploy. Implantar o backend com as migrações 018–020 antes do frontend. Confirmar healthcheck, catálogo vigente e que as flags novas continuam desligadas.

## Finalização comercial — 2026-12-11

Este escopo substitui as decisões anteriores sobre fornecedor preferencial, teto diário e nome da oferta paga.

- **Gratuito (R$ 0,00).** Somente placa, marca, modelo e ano. Identificação com Placadata por padrão. Selecionar `VEHICLE_PREVIEW_PROVIDER=api_placas` somente quando houver aprovação e saldo contratados. Chave da alternativa: `API_PLACAS_KEY`. Uma chamada por tentativa tarifável, sem fallback ou repetição automática.
- **Completo (R$ 12,90).** Reutiliza o SKU `provenance`. A venda exige oferta configurada, e-mail verificado, capacidade e custos liberados. O webhook confirma o pagamento antes do processamento. O catálogo legado continua disponível às leituras de pedidos anteriores.
- **Dados.** A cobertura de chassi exige licença específica e revisão da base de tratamento. O novo relatório descarta dados de proprietário, documentos, RENAVAM, débitos, multas e restrições. Ausência, indisponibilidade e falta de cobertura são estados diferentes.
- **Limites.** Teto diário de 500 centavos para o Gratuito, com orçamento mensal configurável. O saldo aproximado informado precisa de um valor conciliado antes da ativação. A reserva preserva capacidade de entrega dos pedidos já vendidos. Cache de respostas fica desligado até autorização.
- **Ativação gradual.** Manter a autenticação por e-mail e o acesso legado. Habilitar cada oferta quando seus pré-requisitos estiverem satisfeitos. Confirmar os serviços no Railway e verificar readiness e catálogo por GET. A validação comercial com pagamentos ou chamadas tarifadas cabe ao responsável.
- **Reversão.** Para pausar, desligar a prévia e a oferta paga por seus respectivos controles, mantendo conciliação, geração de pedidos já pagos e acesso aos relatórios. Para reverter código, retomar os deploys anteriores registrados no Railway após avaliar os pedidos criados e a compatibilidade de schema. Preservar as migrações aditivas e os dados.

O ingresso HTTP do Railway documenta `X-Real-IP` como identificação do endereço remoto. O BFF usa um cabeçalho de ingresso confiável e um segredo compartilhado com o backend para enviar os metadados assinados. O backend valida o widget Turnstile antes de reservar custo. [Especificação do ingresso Railway](https://docs.railway.com/networking/public-networking/specs-and-limits#limits)

| Controle | Configuração vigente e pré-requisitos |
|---|---|
| Catálogo | `GUEST_COMMERCIAL_V1_ENABLED=true`. O preço inicial do SKU `provenance` é 1290 centavos no catálogo de banco. As rotas públicas antigas permanecem fechadas. |
| Prévia | `VEHICLE_PREVIEW_PROVIDER=placadata`, `VEHICLE_PREVIEW_DAILY_LIMIT_CENTS=500`, limite mensal em `VEHICLE_PREVIEW_MONTHLY_LIMIT_CENTS`, `PLACADATA_PLATE_LOOKUP_COST_CENTS` e aprovação `PLACADATA_PREVIEW_COMMERCIAL_APPROVED`. Alternativa usa `API_PLACAS_KEY`, `API_PLACAS_LOOKUP_COST_CENTS` e `API_PLACAS_COMMERCIAL_APPROVED`. |
| Saldo | `PLACADATA_OPERATIONAL_BALANCE_CENTS` é o saldo conciliado observado em `PLACADATA_BALANCE_AS_OF` (UTC ISO 8601). `PLACADATA_PAID_RESERVE_CENTS` preserva um piso para vendas futuras além dos compromissos registrados. Reconciliar se a conta tiver consumidores externos. |
| Ingresso e Turnstile | Configurar `VEHICLE_PREVIEW_BFF_SECRET` nos dois serviços e `VEHICLE_PREVIEW_TRUSTED_IP_HEADER=x-real-ip` no frontend Railway. Usar as configurações privadas de chaves e hostname no backend e confirmar o host autorizado no widget. |
| Relatório | Configurar `PLACADATA_COMMERCIAL_REPORT_COST_CENTS` após confirmação do fornecedor. `GUEST_COMMERCIAL_V1_HISTORY_APPROVED` pressupõe liberação de toda a cobertura anunciada. Habilitar a oferta com os controles de checkout e catálogo existentes. `PLACADATA_COMMERCIAL_CHASSIS_APPROVED` é separado. Para pausar novas vendas, retirar o SKU do catálogo ou desligar `GUEST_HISTORY_CHECKOUT_ENABLED`. Preservar o worker e a configuração do fornecedor para pedidos já vendidos. |
