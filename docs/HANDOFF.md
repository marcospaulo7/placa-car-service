# Handoff — 2026-12-09

## Ativação do acesso por e-mail — 2026-12-11

Resend e OTP ativados no Railway com o remetente aprovado pelo responsável. O backend confirmou `emailAuth=true` e `emailAccess=true` para a Básica de R$ 1,90. Não houve envio de teste. A entrega de código aguarda confirmação pelo destinatário. Prévia tarifada e Procedência seguem desativados.

## Experiência comercial V1 — 2026-12-11

O código integra API Placas, Turnstile, origem autenticada pelo BFF, orçamento independente, cache opcional e observabilidade agregada. A interface tem identificação gratuita, categorias bloqueadas, planos na mesma página, OTP e Minhas Consultas. O fluxo V1 oferece Procedência após liberação, e a Básica continua disponível enquanto a V1 estiver desligada. Mudanças aditivas 018–020.

Builds e `git diff --check` passaram. As suítes unitárias passaram com 42 testes no backend e 8 no frontend. Playwright com fixtures passou a 375 e 1440 px. A auditoria das dependências de produção retornou zero alertas após elevar Zod a 4.6.7 no backend. O plano em `docs/UX_REDESIGN.md` reúne configuração, licenças e rollback.

A integração offline em PostgreSQL 17 descartável aplicou as migrações até 020 duas vezes. Validou prévia concorrente em duas instâncias, cache, limites, rejeição de Turnstile inválido e repetido, OTP, isolamento de titularidade, preferência, webhook idempotente, geração e estorno. Confirmou a compra simulada do Procedência com a cota de prévia esgotada. As métricas agregadas foram verificadas com bearer e fixtures.

Railway confirmou backend `cb6f95b` e frontend `128ae14` com status SUCCESS. Os serviços seguem `release/commercial-v1`. Os endpoints públicos de prontidão, catálogo, prévia, consulta e histórico responderam HTTP 200. O catálogo confirmou somente a Básica a R$ 1,90, com V1, prévia e autenticação por e-mail desligadas.

As flags novas permanecem desativadas. Nenhuma consulta tarifada, compra, recarga, envio real de e-mail ou contratação foi realizada.

## Decisões sobre o novo fluxo — 2026-12-10

Prévia gratuita com custo zero, Procedência pago e remetente ativo no Resend informado pelo responsável. A revisão dos documentos encontrou apenas identificação Placadata tarifada. Falta identificar o fornecedor gratuito e confirmar termos e franquia antes de implementar o adaptador. Sem alterações no runtime, envio, deploy ou consumo de créditos.

## Remodelação implementada em branch isolada — 2026-12-10

Plano em `docs/UX_REDESIGN.md`. Backend e frontend integram prévia de identificação sob orçamento, OTP e sessão de e-mail, checkout pelo proprietário verificado e histórico com compatibilidade dos pedidos antigos. Branch `feature/ux-redesign`, sem deploy e com as flags novas desativadas por padrão. Falta confirmar remetente, subcota e valor comercial da oferta de desbloqueio antes da abertura. Backend `f210059`. Build, TypeScript, `git diff --check` e teste focado da prévia passaram. A suíte offline teve 29 aprovações e uma falha reproduzida também no commit-base `beca909`, por expectativa divergente do catálogo CredPro. Migrações ainda não aplicadas a um banco. Nenhuma chamada a fornecedor, cobrança ou envio.

## Planejamento da remodelação — 2026-12-10

Plano em `docs/UX_REDESIGN.md`, com referência comercial pública, componentes do Personal MVP e revisão de código e documentação nas bases backend `beca909` e frontend `fdc7721`. Branch `docs/ux-redesign` separada do deploy automático. Verificação documental e `git diff --check`. Nenhuma alteração de runtime, chamada comercial, envio de e-mail, teste funcional ou deploy.

## Remoção da simulação pública — 2026-12-10

As páginas e APIs de demonstração foram removidas. A página inicial e os componentes de checkout, acompanhamento e resultado usam o fluxo produtivo. Os pedidos existentes seguem nas rotas de acompanhamento e acesso. A Básica é a única oferta ativa. A migração de dados e as flags de venda não foram alteradas nesta etapa. Nenhuma compra, consulta paga ou recarga foi realizada.

## Abertura da Básica — 2026-12-10

O responsável cadastrou o identificador da conta vendedora no Railway. A verificação retornou worker pronto e checkout configurado. A produção passou a ofertar somente a Básica por 190 centavos, com consulta pública gratuita desativada. A demonstração fictícia continua disponível. O teto diário de 500 centavos segue configurado para consumo sobre o saldo existente.

O deploy da configuração passou e o GET do catálogo avulso confirmou a oferta. Nenhuma preferência de pagamento, compra real, recarga ou consulta paga foi criada nesta etapa. A confirmação de pagamento e a entrega de um pedido real ainda aguardam a primeira compra do responsável.

## Capacidade pré-pagamento e worker da Básica — 2026-12-10

A abertura da Básica foi autorizada após confirmação do webhook pelo responsável. Teto inicial de 500 centavos por dia sobre o saldo existente. Recarga automática ou manual pelo agente fica fora da autorização.

A migração 014 prepara os campos de reserva e registra a Básica como ativa no banco. A venda também exige as flags, a configuração de produção e o sinal recente do worker. A capacidade é conferida sob bloqueio no PostgreSQL antes de criar a preferência de pagamento. A reserva considera o gasto do dia e os pedidos em aberto. A preferência vence em 30 minutos e sua capacidade permanece reservada por mais 24 horas para acomodar notificações tardias. Meios de pagamento de liquidação lenta por boleto ou terminal ficam excluídos no checkout avulso. A validade de acesso ao resultado permanece de 30 dias a partir da criação do pedido.

O worker integrado usa o processo existente do backend e a mesma fila privada. Planos de histórico continuam fora desta abertura e exigem `GUEST_HISTORY_CHECKOUT_ENABLED`. Sem chamada de fornecedor, pagamento ou recarga durante a implantação. A função de disparo HTTP continua exigindo o próprio segredo. O worker integrado não chama essa função e foi confirmado pelo sinal no banco. A ativação comercial ficou pendente de `MP_COLLECTOR_ID` válido. A configuração do Mercado Pago em produção e o teto de 500 centavos foram aplicados no Railway. Os commits `99ef92a`, `58fdd76` e `3dcb8f6` tiveram deploy confirmado. Os builds passaram.

## Consulta avulsa sem e-mail — 2026-12-10

Backend `b850c52` e frontend `2922866` implantados no Railway com status SUCCESS. O catálogo público confirmou Básica de 190 centavos inativa e checkout fechado. A página `/minhas-consultas` respondeu HTTP 200. A consulta pública gratuita anterior continua disponível até a ativação autorizada do novo fluxo.

O checkout avulso coleta a placa e o plano. O cliente recebe o código na tela antes de seguir para o Mercado Pago. Em `/minhas-consultas`, o cookie vincula os pedidos ao navegador por até 30 dias desde o pedido. Recuperar por código abre uma consulta sem conceder desconto nem inseri-la no histórico. O código é derivado no servidor e somente o hash é persistido. A geração avulsa entrega diretamente na tela, sem criar tarefa de e-mail. O fluxo antigo permanece disponível para pedidos legados.

A migração 013 cadastra a Básica inativa por 190 centavos. O servidor calcula 12% para outra placa a partir de um relatório elegível do mesmo navegador, com arredondamento em centavos. O upgrade da mesma placa da Básica para Procedência deduz o valor efetivamente pago sem acumular o desconto. O checkout usa o preço gravado no pedido. O worker só faz a chamada paga depois da conciliação do pagamento, com reserva única e teto diário separado para pedidos avulsos.

`GUEST_ORDERS_ENABLED` permanece desligada por padrão. Ao ligá-la, a consulta real pública gratuita e o checkout público legado ficam bloqueados. Para liberar a Básica, confirmar webhook de produção, disparo privado do worker, `GUEST_DAILY_PROVIDER_LIMIT_CENTS`, demais variáveis de pagamento e worker, e ativar `products.basic` no banco. O Resend fica fora dos requisitos avulsos. Respeitar as liberações próprias dos planos de histórico.

Os builds dos dois repositórios e `git diff --check` foram executados. Sem pagamento, chamada paga, e-mail ou homologação nesta etapa.

## Deploy automático por branch — 2026-12-10

O Railway segue as branches `feature/offline-safety` no backend e `feature/offline-mvp` no frontend, sem commit fixado. A reconexão implantou `8f216e3` e `4e089b1`, respectivamente, com status SUCCESS. Cada push às branches vinculadas aciona o deploy do serviço correspondente. Nenhuma variável comercial foi alterada.

## Ondas 3 a 7 — Preparação comercial — 2026-12-10

Backend `b66f54d` e frontend `f814b8f`. O responsável adiou a configuração do Resend e autorizou avançar nas demais ondas. Checkout permanece fechado.

- **Onda 3 · Parcial.** O backend documenta o Procedência a R$ 12,90, critérios de cobertura, cálculo da margem e a sequência para operação com Mercado Pago em produção. R$ 1,90 é a referência pública para o histórico, sujeita à confirmação na conta e licença da Placadata. Faltam a tarifa efetiva do Mercado Pago e a aprovação de termos, privacidade, cancelamento, suporte e retenção.
- **Onda 4 · Adiada.** A pausa de novas vendas usa `CHECKOUT_RELEASE_READY`. A liberação depende da entrega, do worker privado e da autorização de venda. Nenhum pedido iniciado.
- **Onda 5 · Parcial.** O worker encaminha o Completo sem ficha técnica ou histórico FIPE verificável para revisão quando ambos faltam. O checkout impede a venda do Completo da CredPro enquanto esse adaptador não entregar complementos verificáveis. R$ 29,90 segue como referência. Faltam aprovação do preço e confirmação de cobertura, licença e custo.
- **Onda 6 · Parcial.** Para pedidos existentes com recall contratado, a ausência de cobertura confirmada encaminha o pedido para revisão. Recall não substitui as categorias de procedência. Sem oferta adicional ativa. Renajud e fotos dependem de aprovação separada.
- **Onda 7 · Parcial.** Consulta privada ligada ao comparador Reef existente, sujeito às flags comerciais, autorização, versão e ano equivalentes, FIPE e cota. A interface exige cinco ou mais anúncios. A consulta pública continua restrita à identificação. Faltam credencial, esquema real, custo e licença dos anúncios. O fluxo não faz consulta complementar para descobrir a versão.

Os dois `npm run build` e `git diff --check` passaram. Sem testes funcionais, deploy, e-mail, consulta externa ou cobrança nesta etapa.

## Onda 2 — Pagamento e entrega — 2026-12-10

**Decisão atualizada.** O responsável confirmou o uso das informações de produção do Mercado Pago e descartou sandbox e testes. A verificação em aberto para o responsável é o Resend. O Railway confirmou a presença de `EMAIL_PROVIDER`, `EMAIL_FROM`, `RESEND_API_KEY` e `EMAIL_ENABLED`, com os valores protegidos. Conferir domínio verificado no painel do Resend e correspondência com o remetente e a chave cadastrados no backend. Esta atualização não altera variáveis nem aciona pagamentos, worker ou envio. A inspeção anterior do worker segue registrada abaixo.

Parcial. A lista redigida pelo responsável foi registrada no ROADMAP.md de ambos os repositórios. No Railway, a inspeção retornou apenas nomes de variáveis. O backend já tem `MP_CHECKOUT_MODE`, `MP_COLLECTOR_ID`, `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `EMAIL_PROVIDER`, `EMAIL_FROM`, `RESEND_API_KEY`, `REPORT_DELIVERY_SECRET` e `WORKER_TRIGGER_SECRET`. A presença dos nomes não confirma os valores. O catálogo público exibiu `publicCheckout=false` e os dois planos pagos inativos.

1. Mercado Pago em produção por decisão do responsável. O endereço previsto para o webhook usa o caminho `/api/webhooks/mercado-pago` do frontend. O cadastro do webhook não foi verificado nesta inspeção.
2. No Resend, confirmar a autorização do remetente e cadastrar diretamente no Railway a chave e o endereço correspondente em `RESEND_API_KEY` e `EMAIL_FROM`, com `EMAIL_PROVIDER=resend`.
3. Confirmar os segredos independentes de entrega e disparo. O comando privado `npm run worker:trigger` está disponível. O Railway lista frontend, backend e Postgres, sem serviço dedicado ao agendamento. Falta definir o agendador privado, com autorização para eventual recurso adicional. Consulte `docs/worker-operations.md` para a origem interna e a referência ao segredo.

Foram consultados o catálogo público e os metadados do Railway. Nenhum segredo foi lido, nenhuma variável foi alterada e nenhuma chamada a fornecedor, cobrança ou homologação foi realizada nesta atualização.

## Onda 1 — Identificação e impressão do relatório — 2026-12-10

Backend `d8d3506` e frontend `4f17a4d` implantados no Railway com status SUCCESS. A Procedência reaproveita placa, marca, modelo e ano-modelo da consulta vinculada ao pedido. A data usa o início da consulta no fuso de Brasília. A fonte da identificação é registrada para novas consultas e exibida quando disponível. Sem migração de banco.

O botão **Imprimir ou salvar PDF** está no relatório privado, no exemplo em `/demo#relatorio` e no relatório gerado pelo fluxo de demonstração. O diálogo do navegador oferece impressão e salvamento em PDF. A versão impressa mantém os estados das categorias e identifica os dados fictícios da demonstração.

`git diff --check` e `npm run build` passaram nos dois repositórios. Conferido o status dos dois commits no Railway. A validação manual da impressão e do relatório privado ficou pendente, conforme a orientação de seguir sem testes e homologação. Nenhuma consulta externa, cobrança ou envio de e-mail foi executado. A próxima etapa é a onda 2.

## Fluxo navegável com dados simulados — 2026-12-10

Backend `4021a8e` e frontend `62acfa7` implantados no Railway com status SUCCESS. A demonstração em `/demo#fluxo` cobre consulta, escolha de plano, pagamento fictício, caixa de entrada simulada, relatório e recuperação por código. Os códigos de demonstração expiram em 30 minutos e são isolados do fluxo real. A API de simulação não cria pedidos reais nem chama fornecedores.

Builds passaram nos dois repositórios e a página publicada exibiu a nova entrada. O catálogo confirmou a consulta simples ativa e o checkout público e os planos pagos inativos. Não houve suíte de testes, homologação ou consumo de créditos. A instalação atual continua no Railway; os nomes de configuração também podem ser usados em outro host.

## Abertura da consulta simples — 2026-12-10

Por autorização expressa do responsável, a consulta simples passou a aceitar acesso público sem código em `/consulta` e pelo botão da página inicial. Backend `f7864a9` e frontend `9a1fcdf` foram implantados com status SUCCESS. O backend exige `PUBLIC_PLATE_LOOKUP_ENABLED=true` e vincula a abertura à Placadata no modo simples configurado a 10 centavos. A cota acumulada de R$ 10 e seu histórico de consumo continuam em vigor.

A página abre sem campo de código e o catálogo público confirmou a identificação ativa e os planos pagos inativos. O fluxo privado de checkout mantém o código forte. Para pausar somente o acesso público, desabilitar `PUBLIC_PLATE_LOOKUP_ENABLED`. Não houve consulta paga, pagamento ou envio nesta verificação.

## Completo, recall e acompanhamento do pedido — 2026-12-09

Backend `183c8d6` e frontend `e92ab48` publicados no Railway com status SUCCESS. O Completo da Placadata pode apresentar ficha técnica e histórico FIPE quando correspondem à versão identificada no retorno. É necessária configuração de custo própria; retorno sem complemento verificável vai para revisão. O recall CredPro é opcional, exige flag e teto próprios e sua inclusão é registrada no pedido pela migração 012. Renajud e fotos de leilão seguem fora da oferta.

A tela de acompanhamento separa pagamento, geração e entrega por e-mail com dados do próprio pedido. O roteiro comercial em `docs/release-safety.md` lista critérios de custos, preços, privacidade, termos, retenção e operação. Nenhum preço ou flag de venda foi alterado. Os builds passaram; sem testes de integração, homologação ou chamadas aos fornecedores.

## Leitura do relatório — 2026-12-09

Frontend `63652f9` publicado com status SUCCESS no Railway. A demonstração e o relatório privado mostram um resumo por estado de evidência, priorizam os registros encontrados e exibem a fonte quando identificada. A indisponibilidade de uma categoria fica explícita, e a página privada distingue link expirado de falha temporária.

Nesta etapa o responsável solicitou continuidade de desenvolvimento sem testes ou homologação. Nenhum teste local, consulta paga ou pagamento foi executado. A configuração comercial permanece pausada.

## Tarefa 5 — preparação da liberação comercial

Backend `4ff6665` implantado com status SUCCESS no Railway. O comando `npm run release:check -- sandbox|production` verifica a configuração do Procedência e lista apenas os nomes das pendências, sem chamadas externas nem exibição de valores. O roteiro de ativação e pausa foi documentado em `docs/release-safety.md`.

A checagem passou com variáveis sintéticas completas e sinalizou a configuração vazia. Build, typecheck e 31 testes backend passaram. Em produção, a consulta privada respondeu HTTP 200, o catálogo continuou sem ofertas ativas e a chamada sem código retornou HTTP 403. Nenhum pagamento, consulta com crédito ou e-mail foi disparado.

A ativação comercial ainda depende da homologação real do Mercado Pago, Placadata, Resend e worker privado. Conferir custo, cobertura contratada e aprovação de termos antes de habilitar o Procedência. Nenhum plano foi ativado.

## Tarefa 4 — revisão dos planos e preços

A proposta para homologação mantém o Procedência com Placadata por R$ 12,90, condicionado à cobertura, licença e custo comprovados. O Completo segue inativo. R$ 29,90 é referência para uma oferta diferenciada caso se use o pacote CredPro de R$ 19,00 e os detalhes adicionais sejam utilizáveis. O catálogo em produção ainda retorna R$ 24,90 para o Completo, sem disponibilidade. Nenhum preço de produção foi alterado.

A análise de sensibilidade do backend está em `docs/vendor-evaluation.md`. Os cenários de tarifa são hipóteses e não incluem impostos, e-mail, estornos, infraestrutura ou identificações gratuitas que não viram venda. A consulta simples teve débito de R$ 0,10 confirmado pelo responsável. Nenhuma consulta adicional ou compra foi realizada.

## Tarefa 3 — falhas simuladas do Procedência

A validação passou com frontend, backend e PostgreSQL 17 descartável, com as 12 migrações aplicadas e respostas de provedores simuladas. O estorno total revogou o link mesmo após aprovação tardia. O estorno parcial antes da geração e um segundo pagamento distinto impediram a consulta de histórico. A repetição do mesmo evento preservou o pedido. Histórico sem evidências e HTTP 503 do fornecedor foram encaminhados para revisão sem nova chamada. Na falha temporária de envio, a fila retomou a entrega com o mesmo conteúdo e a mesma chave de idempotência sem refazer histórico.

O limite de checkout também bloqueou uma sexta tentativa no mesmo intervalo durante os testes. A janela foi reiniciada apenas no banco descartável para executar o cenário de HTTP 503. Não houve contato com provedores reais, consumo de créditos, mudança em produção ou deploy de runtime.

## Tarefa 2 — validação simulada de ponta a ponta

Os builds passaram e as suítes unitárias tiveram 31 testes aprovados no backend e 8 no frontend. Em processo local com frontend, backend e PostgreSQL temporário, as 12 migrações foram aplicadas. O fluxo confirmou bloqueio sem código, identificação privada, checkout sandbox, webhook assinado, mudança de pendente para pago, geração do relatório, entrega simulada, acesso por token e reenvio sem sessão. A resposta simulada confirmou alienação ativa e manteve sinistro indisponível.

Placadata, Mercado Pago e Resend foram substituídos por respostas de teste. Qualquer destino de rede externo sem resposta simulada era rejeitado. Nenhuma transação real, consulta paga, envio real, mudança de configuração ou ação sobre o banco de produção ocorreu nesta rodada. A integração real segue pendente de configuração da conta sandbox, webhook, Resend e execução privada do worker com autorização do responsável.

## Tarefa 1 — preparação da homologação no ambiente existente

O responsável optou pelo mesmo ambiente Railway, sem criar outro. O backend `0b3c836` foi implantado com a migração `011_checkout_mode.sql`. O checkout registra sandbox ou produção no pedido e o webhook exige consistência com o campo `live_mode` e o modo atual. Dois testes focados e o typecheck passaram. A consulta privada abriu em produção e o catálogo continuou sem ofertas ativas.

O Railway foi preparado com modo sandbox, origem do frontend, Placadata com teto preliminar de R$ 1,90 e Resend como provedor de entrega. Checkout, pagamentos, histórico, worker e e-mail continuam desativados. Os nomes pendentes foram cadastrados com valores provisórios, conforme o roteiro de `docs/release-safety.md`. Ainda faltam credenciais autorizadas de teste, coletor e webhook do Mercado Pago, remetente Resend e a configuração do disparo privado. Nenhuma credencial real foi lida ou alterada. Nenhuma consulta paga, pagamento ou e-mail foi realizado.

## Publicação das integrações preparadas — 2026-12-09

As branches de desenvolvimento foram publicadas por autorização do responsável. Railway confirmou status SUCCESS para backend `b0713a4` e frontend `565c1fc`, com checkout privado de procedência, worker e opção CredPro disponíveis no código. A Placadata continua responsável pelo piloto de identificação. A CredPro e os planos pagos seguem sem ativação comercial.

Builds passaram nos dois repositórios. Em produção, a consulta privada respondeu HTTP 200, o catálogo público ficou sem ofertas ativas e uma solicitação sem código recebeu HTTP 403 antes da consulta. Nenhum crédito foi consumido. A homologação de cobrança, processamento e entrega permanece para a rodada conjunta.

O responsável autorizou o fluxo contínuo de commits e deploys deste projeto. Essa autorização não ativa serviços pagos nem autoriza usar os créditos da consulta privada em seu lugar.

## CredPro como fornecedor opcional — 2026-12-09

Backend `4208a8c` adiciona `VEHICLE_PROVIDER=credpro` para identificação pela placa e uma referência FIPE sem mês de competência. Exige código de acesso do responsável, `CREDPRO_API_KEY` e `CREDPRO_VEHICLE_LOOKUP_COST_CENTS` de pelo menos 12 centavos. Histórico pode ser escolhido separadamente por `HISTORY_PROVIDER=credpro`, com teto de custo por plano. O adaptador usa as estruturas documentadas de leilão, indício de sinistro, roubo/furto e gravame. Não troca de fornecedor automaticamente. As chaves de demonstração da CredPro não habilitam consultas reais nesses fluxos.

Frontend `0536c57` mostra a referência FIPE quando recebida e lista os planos pagos disponibilizados pelo catálogo privado. A Placadata segue como padrão. A checagem de tipos passou nos dois repositórios. Foram preparadas regressões offline; a execução da suíte e a homologação foram reservadas para a rodada conjunta. Nenhuma ativação, chamada comercial ou publicação foi feita.

## Preparação para homologação conjunta do Procedência — 2026-12-09

O backend `6d0e233` protege a criação do checkout com o código de acesso do responsável, separa os links de sandbox e produção e sinaliza revisão quando o relatório inteiro fica indisponível. Inclui o comando de disparo privado do worker, que ainda precisa ser agendado. O frontend `b78ddf9` conecta um resultado da consulta privada ao Procedência com preço do catálogo, e-mail de entrega e retorno do pagamento. A Placadata será o fornecedor do primeiro teste e o plano Completo continua indisponível com esse adaptador.

Typecheck passou nos dois repositórios e a sintaxe do comando do worker foi conferida. Foram preparados testes unitários do seletor de checkout. A execução da nova suíte e a homologação funcional foram reservadas para a rodada conjunta. Nenhuma consulta, pagamento, envio, implantação ou mudança de infraestrutura foi feita.

A rodada conjunta ainda exige ambiente isolado, credenciais de sandbox, coletor e webhook do Mercado Pago, entrega Resend, preço e cobertura da Placadata e autorização do responsável para uma consulta de histórico. O roteiro está em `docs/release-safety.md` no backend.

## Revisão de cobertura do relatório — 2026-12-09

A Placadata lista sinistro, leilão, roubo/furto e restrições no produto completo de R$ 1,90 em sua documentação pública. O exemplo consta com alienação fiduciária ativa, agora reconhecida pelo adaptador local. Typecheck e 27 testes offline passaram. Nenhuma consulta paga foi feita nem houve deploy. O próximo teste privado depende de confirmar produto, cobrança e cobertura no painel; o comparativo consta em `vendor-evaluation.md`.

## Interface do piloto simplificado — 2026-12-09

Frontend `8360772` implantado com status SUCCESS no Railway. A página inicial tem visual automotivo e acesso direto à demonstração. A consulta privada mostra a identificação da placa com marca, modelo e ano, informa o escopo do piloto e preserva a chave da mesma placa enquanto a página fica aberta.

Build, typecheck e oito testes unitários passaram. O fluxo foi conferido localmente no Chromium em 320, 375 e 1440 px com respostas simuladas. A nova página inicial, a demonstração e a consulta privada responderam em produção. A submissão sem código retornou HTTP 403. Nenhuma chamada à Placadata foi feita durante a validação.

## Piloto de identificação simples — 2026-12-09

Backend `09e56c3` implantado com status SUCCESS no Railway, incluindo a correção de leitura do retorno Placadata. A consulta privada pede apenas `campos=placa`, sem chamar o fornecedor de anúncios. A reserva desse modo usa `PLACADATA_PLATE_LOOKUP_COST_CENTS=10`. A configuração anterior de custo fica vinculada à revisão anterior e a cota acumulada segue em R$ 10.

Typecheck, build e 26 testes offline passaram. O teste de transporte confirma o parâmetro enviado e a leitura da identificação simples. O bloqueio sem código válido retornou HTTP 403 em produção. Nenhuma chamada comercial foi feita. O responsável confirmou uma consulta simples em produção, com identificação exibida no frontend. O bloco FIPE da resposta indicava outra versão e não foi exibido. O responsável confirmou o débito de R$ 0,10 no extrato. A placa, o chassi e o JSON não foram versionados.

## Correção da leitura da Placadata — 2026-12-09

No commit local `4a3ade2`, a identificação passa a aceitar os blocos de cadastro enviados pela Placadata e mantém compatibilidade com o formato anterior. O JSON fornecido pelo responsável trouxe versões diferentes nas seções de cadastro e FIPE/ficha. O adaptador preserva a identificação do cadastro e omite os dados complementares que não correspondem a ela. A amostra original foi reproduzida offline com transporte falso e não foi versionada.

Build, typecheck e 25 testes offline passaram. A correção ainda aguarda deploy. Uma consulta paga já processada não é repetida automaticamente.

## Consulta privada de validação — 2026-12-09

A rota `/consulta-privada` recebe um código de acesso enviado no cabeçalho Authorization. O backend verifica esse código antes de reservar orçamento ou chamar a Placadata. A página inicial pública oferece a demonstração. O Railway mantém desativada a flag antiga `VEHICLE_LOOKUP_ENABLED`; a versão privada usa `OWNER_LOOKUP_ENABLED`.

| Repositório | Commit fixado no Railway |
|---|---|
| Backend | `a20c808` |
| Frontend | `55d3897` |

O custo informado foi de R$ 0,10 por consulta de placa, R$ 0,50 por ficha técnica e R$ 0,35 pelo histórico FIPE. A reserva configurada é de 95 centavos por consulta, dentro da cota acumulada de 1000 centavos. Não alteramos essa cota. Não houve chamada à Placadata nesta validação.

O responsável cadastra dois valores independentes com `openssl rand -hex 32` em `placa-car-service` → Variables. `OWNER_LOOKUP_TOKEN` é o código usado na tela privada e `REQUEST_GUARD_SECRET` fica apenas no Railway. Ambos foram criados com valores provisórios que bloqueiam o uso. Após aplicar as variáveis, o responsável pode testar uma placa real. Nenhum valor real foi lido ou adicionado nesta etapa.

Build e typecheck passaram nos dois repositórios. Passaram 21 testes offline no backend e 8 no frontend.

Em produção, a página privada respondeu HTTP 200 com noindex. A API respondeu HTTP 403 para ausência de token e token sintético inválido. O catálogo público manteve a consulta inativa.

## Preparação da próxima liberação — 2026-12-09

Trabalho integrado nas branches locais, sem novo deploy. A versão inicial do Railway segue nos commits de runtime do release registrado abaixo.

| Repositório | Commit | Alteração |
|---|---|---|
| Backend | `3e014c7` | Consulta gratuita e catálogo compartilham a condição de disponibilidade |
| Backend | `1d7d76f` | Recuperação de leases em lotes e limite de quatro minutos para o CredPro |
| Backend | `98bb4f8` | Checkout valida configuração de entrega, compatibilidade do plano, preço e custo de histórico |
| Frontend | `d40dfd1` | Estados de consulta e compra indisponíveis, com acesso à demonstração |

Build, typecheck e testes offline passaram em ambos os repositórios, com 20 testes no backend e 8 no frontend. Cinco cenários de interface também passaram no Chromium com respostas locais simuladas. O SQL novo de recuperação de leases foi revisado estaticamente. Os contratos dos fornecedores, agendamento privado e homologação de pagamento continuam pendentes.

O Railway confirmou os nomes `MP_ACCESS_TOKEN` e `MP_WEBHOOK_SECRET` no backend, sem leitura dos valores. `MP_COLLECTOR_ID` não apareceu na configuração inspecionada. A próxima homologação precisa confirmar a conta e o ambiente do Mercado Pago, a assinatura do webhook e o fluxo de entrega. O adaptador atual usa `init_point` e não seleciona um modo sandbox explícito. A consulta real também depende de autorização comercial do fornecedor de identificação, licença e custo máximo comprovado.

## Release inicial no Railway — 2026-12-09

O deploy foi autorizado para os serviços existentes. O Railway está fixado nos commits de runtime abaixo, nas branches de desenvolvimento. O deploy preserva o domínio existente do frontend e a rede privada do backend.

| Serviço | Commit de runtime | Resultado Railway |
|---|---|---|
| Backend | `ad2f6c9` | SUCCESS |
| Frontend | `fff2a3c` | SUCCESS |

- `ad2f6c9` exige que os arquivos SQL da revisão constem em `schema_migrations` antes de o backend responder pronto. As 11 migrações foram executadas em PostgreSQL 17 isolado e a segunda execução não reaplicou nenhuma. O pre-deploy do backend no Railway usa `npm run migrate`.
- `ee5c798` deixa a prontidão do frontend independente do backend e valida a origem canônica das requisições. `fff2a3c` publica uma demonstração estática identificada como fictícia, com navegação por teclado e mensagens de falha em português.
- Builds e checagens TypeScript passaram. `npm test` passou com 15 testes no backend e 5 no frontend. O Chromium foi usado localmente para revisar cinco páginas em 1440 e 375 px e os estados de navegação e foco em 320 px com respostas interceptadas.
- A consulta de placa real continua indisponível. O preço gratuito para o usuário depende de um fornecedor de identificação autenticado, custo aprovado e saldo na cota inicial. A demonstração depende apenas do frontend. Pagamentos, chamadas comerciais, credenciais e indexação não foram ativados.
- O domínio existente respondeu HTTP 200 em `/`, `/demo`, `/api/ready` e `/robots.txt`. A demonstração identifica os dados fictícios e mantém `noindex`.

## Etapa offline anterior

A etapa offline foi integrada localmente em `feature/offline-safety` (base `41752e4`) e `feature/offline-mvp` (base `4cc9ed0`). Os commits abaixo foram integrados antes do release.

| Repositório | Commit | Alteração |
|---|---|---|
| Service | `cb9b9ce` | Reserva de custo por job, verificações de pagamento e lease, retenção no mesmo lote e lockfile |
| Service | `9386194` | Associação da consulta à sessão, repetição consistente e evidência FIPE/mercado |
| Service | `ae10ca0` | Recuperação sem sessão preserva link original, com reenvio limitado e idempotente |
| Service | `db6d2c0`, `a3e3228` | Estornos e duplicidade em revisão, bloqueio de trabalhos pendentes e regra compartilhada para checkout e catálogo |
| Service | `bf46dae` | E-mail de relatório inclui o ID do pedido e instruções de recuperação |
| Service | `226f6d2` | Validação de preço e filtragem de evidências CredPro/Placadata |
| Frontend | `1ecdbec`, `4130aca` | Limites em bytes nas rotas do BFF, bloqueio de redirecionamentos e regressões offline |
| Frontend | `f0ace36` | Design system Tailwind/Radix, fluxos comerciais e privados em português, gate de indexação e lockfile |
| Frontend | `f152370` | Teste reproduzível da regra de indexação e comando npm de testes offline |

O Personal MVP foi consultado em modo de leitura como referência de componentes, CSS global, organização e SEO. A interface usa identidade própria do Placa Car.

## Validação executada

- Service em `226f6d2` e frontend em `f152370`. `npm run typecheck`, `NEXT_TELEMETRY_DISABLED=1 npm run build` e `git diff --check` passaram nos dois repositórios com Node 24.22.3 e Next 16.5.1.
- `npm test` passou com 15 testes no service e 3 no frontend. Os transportes de testes de histórico são falsos. A comparação do contrato de checkout `id/url` foi estática.
- As migrações 008, 009 e 010 foram revistas no código. A execução em PostgreSQL, os testes integrados, a conferência visual e a validação em navegador permanecem pendentes.

## Retomada

1. Confirmar contratos e amostras sanitizadas de Placadata, Reef e CredPro, incluindo equivalência da versão exata, itens de cada plano, significado de ausência, preços e licenças. Atualmente o Placadata recusa o plano Completo e o CredPro só interpreta evidência dos itens requisitados. A cota inicial de consulta grátis inclui a comparação de anúncios.
2. Com autorização, validar as migrações e as transações em PostgreSQL isolado, a assinatura/ordenação de eventos do Mercado Pago, a janela de idempotência do Resend, a interface em dispositivos reais e o fluxo privado. Pedidos em revisão ficam sem relatório acessível. Reservas de histórico com resultado ambíguo exigem revisão manual.
3. Revisar margem, termos, privacidade, retenção de pedidos/backups e atendimento a titulares. Agendamento, configuração comercial, domínios, indexação, credenciais e lançamento dependem de autorização. Manter os gates comerciais desligados até aprovação.

## Fechamento comercial — 2026-12-14

O novo catálogo apresenta Gratuito (R$ 0,00) e Completo (R$ 12,90 inicial). O Completo conserva o SKU `provenance` e separa a apresentação dos pedidos novos da dos pedidos legados. A prévia usa apenas a identificação básica. Nenhuma chamada tarifada, compra ou recarga foi feita nesta etapa.

A disponibilidade depende de configurações verificadas. Consultar [UX_REDESIGN.md](UX_REDESIGN.md) para ordem de ativação e rollback. Usar `release/commercial-v1` nos dois serviços Railway, com a migração aditiva do backend antes do uso das novas rotas. Preservar autenticação, webhook, geração de pedidos já pagos e leitura legada ao pausar novas vendas.

Validação desta versão em 2026-12-14: typecheck e 47 testes unitários passaram. Auditoria das dependências de produção registrou zero avisos. As migrações 001–021 foram aplicadas e reaplicadas no PostgreSQL local com fixtures. O Railway recebeu as configurações de corte sem disparar deploy imediato. Prévia, cache e venda do Completo seguem sujeitos às liberações documentadas.

Publicação de 2026-12-14 verificada no Railway em `release/commercial-v1`. Backend `0ef9faa` com migração 021 e frontend `54c7e64`, ambos em sucesso. `/api/ready` respondeu pronto e `/minhas-consultas` respondeu HTTP 200. O catálogo apresentou Gratuito (R$ 0,00) e Completo (R$ 12,90), ambos pausados. A configuração retornou autenticação por e-mail ativa. Próximo marco: comprovar licença, saldo, condições dos endpoints e completar configuração Turnstile/BFF antes de liberar. Para rollback, os deploys anteriores usam `cb6f95b` e `938302c`; conferir também as flags, pois reverter código não restaura os valores do ambiente.

### Plano consolidado — primeiro incremento
Teto mensal de R$ 30,00 aprovado no plano. Capabilities informa a disponibilidade da prévia; Técnico e Completo permanecem indisponíveis neste incremento. A migração 022 registra apenas valores financeiros de HTTP 402 da Placadata. Uma recusa posterior ao saldo conciliado bloqueia o uso desse saldo até uma nova conciliação. Build e 49 testes offline passaram. Nenhuma chamada tarifada ou recarga foi realizada.

Publicação do incremento verificada em produção em `release/commercial-v1`, commits `d2c5c84` (backend) e `b53fb6e` (frontend). Ambos em sucesso. Readiness retornou pronto. Capabilities retornou as três ofertas indisponíveis e o catálogo comercial anterior permanece pausado. A chave de sandbox CredPro precisa ser configurada no ambiente privado. Ver diagnóstico público e itens de custo em [vendor-evaluation.md](vendor-evaluation.md).

### Configuração preparada para o catálogo consolidado

No Railway, `VEHICLE_PREVIEW_BFF_SECRET` foi criado no backend e referenciado pelo frontend. `VEHICLE_PREVIEW_MONTHLY_LIMIT_CENTS=3000` complementa o teto diário. A prévia segue desativada até licença, saldo conciliado e verificação operacional do widget. A reserva de consultas pagas considera pelo menos duas vezes o custo Placadata confirmado do Técnico quando `PLACADATA_TECHNICAL_REPORT_COST_CENTS` estiver definido.

`CREDPRO_SANDBOX_API_KEY` deve ser cadastrada como variável privada. Rodar o discovery somente com o modo sandbox explícito, live desligado e chave de teste. O script restringe itens e placas e não repete a criação quando o resultado é incerto. A validação local usa transportes falsos. Consultar [vendor-evaluation.md](vendor-evaluation.md) para custos publicados e limites da evidência.

### Observabilidade PostHog

O envio depende de `FEATURE_POSTHOG_ENABLED`, `POSTHOG_PROJECT_TOKEN`, `POSTHOG_HOST`, `POSTHOG_ID_SECRET` e `POSTHOG_EVENT_BFF_SECRET`. Manter tokens e segredos no servidor. No frontend, usar a flag e o segredo do BFF correspondente. Configurar campanhas em `POSTHOG_ALLOWED_UTM_CAMPAIGNS`. Permitir coleta comportamental somente após consentimento. PostgreSQL é a fonte financeira.

Painéis a configurar no projeto autorizado:

| Painel | Fonte | Alerta inicial proposto |
|---|---|---|
| Conversão | Funil da prévia ao relatório, com etapas de e-mail, pagamento e geração | Queda sustentada das conversões em relação à linha de base. |
| Financeiro | Reservas e conciliação no PostgreSQL, eventos de saldo e orçamento | HTTP 402, limite gratuito atingido ou divergência entre débito e reserva. |
| Operação | Falhas do Turnstile, fornecedor, geração e latências | Aumento sustentado de falhas ou de latência por fonte. |
| Cache | Hits e misses por origem e categoria | Queda persistente de hit rate após cache licenciado ser ativado. |

Dashboards e alertas dependem do acesso ao projeto PostHog. A instrumentação fica desligada neste deploy.

Validação do incremento consolidado: build e 60 testes unitários passaram, incluindo proteção de dados de analytics, fixtures CredPro e bloqueio das ofertas. Migrações 001–027 aplicadas e reaplicadas em PostgreSQL local. O processamento V2 está preparado separadamente e ainda depende de ligar o checkout e o worker após validação dos fornecedores. As compras novas continuam fechadas. Nenhuma chamada tarifada foi feita.

Deploy verificado no Railway em `release/commercial-v1`, backend `ff0ae5c` e frontend `1f09b80`. Migrações 023 a 027 aplicadas. Readiness ok, catálogo consolidado com três planos indisponíveis e Minhas Consultas respondeu HTTP 200. A validação usou GETs e dados sintéticos.

### Pré-checagem do catálogo consolidado

`npm run release:check:v2` informa somente booleanos de configuração e composição. Pode rodar com o ambiente local ou dentro de um serviço ligado ao Railway. Não envia requisições, não consulta saldo e não habilita recursos. Para sandbox, deve indicar `credProSandboxConfiguration: true` antes de rodar o comando de discovery. O sandbox continua separado da entrega dos pedidos pagos.

### Minhas Consultas por e-mail

O acesso a pedidos avulsos agora exige sessão do e-mail verificado. Foram retirados o formulário de código antigo, a operação de recuperação correspondente e o acesso baseado só no navegador. Novos pedidos avulsos exigem e-mail verificado. Pedidos antigos sem vínculo com e-mail não são atribuídos automaticamente e os registros existentes foram preservados.

A geração do Técnico foi ligada ao worker automático e ao disparo privado. A aprovação de entrega `COMMERCIAL_V2_TECHNICAL_FULFILLMENT_APPROVED` permanece desligada e é independente da abertura do checkout. Pagamento, licença, composição, saldo e limites são verificados antes da chamada. O Completo continua dependente do contrato e adaptador CredPro live. Os painéis e alertas têm consultas validadas no PostgreSQL local. Ver [POSTHOG.md](POSTHOG.md).

### Finalização das pendências comerciais e operacionais

O catálogo autenticado CredPro Sandbox foi validado no Railway com a credencial existente. Doze itens fixos retornaram preços e aceitaram placa como único identificador. A pesquisa por placas sintéticas terá execução avulsa pelo comando `node scripts/credpro-sandbox-batch.ts discovery-v1` em sessão autorizada do backend, com `CREDPRO_MODE=sandbox`, `FEATURE_CREDPRO_SANDBOX_ENABLED=true` e `FEATURE_CREDPRO_LIVE_ENABLED=false`. Use a mesma chave de execução para retomar. A revisão automática rejeitou a execução do lote pelo pré-deploy. O comando normal do Railway permanece `npm run migrate`.

O ledger registra preços vigentes por grupo, snapshots por operação e movimentos manuais com chave de referência idempotente. Os R$ 4,00 informados são referência histórica e exigem saldo e data efetiva verificados antes de serem usados. Operação autorizada via PostgreSQL, sem deploy:
- `node scripts/provider-finance.ts balance placadata` mostra a posição conciliada e reservas.
- `node scripts/provider-finance.ts price <fornecedor> <grupo> <centavos> <vigencia-UTC> active|inactive` cria uma nova versão.
- `node scripts/provider-finance.ts movement <fornecedor> opening_balance|reconciliation|credit|adjustment|refund <referencia> <centavos> <data-UTC>` registra movimento documental.
- `node scripts/provider-finance.ts charge <fornecedor> <id-operacao> <centavos> <data-UTC>` concilia cobrança com evidência. Valor zero libera uma reserva somente após confirmação de ausência de cobrança.

O Técnico usa checkout Mercado Pago, e-mail verificado, recibo da prévia e preço confirmado do banco. Compra e entrega têm flags independentes. As chamadas Placadata especificam `campos`. A venda continua pausada até conciliação, preço/licença aprovados e validação da entrega. O Completo não usa respostas do sandbox na entrega. Os painéis locais em [POSTHOG.md](POSTHOG.md) permanecem disponíveis com envio externo desligado até configuração de projeto independente.

Validação da finalização operacional: build e 69 testes offline aprovados. Migrações 001–031 e consultas dos painéis e alertas executadas no PostgreSQL local embarcado. As ofertas seguem sujeitas aos controles comerciais. Sem pagamento real, recarga ou consulta tarifada.

Publicação no Railway verificada em `release/commercial-v1`, backend `fecda74` e frontend `8da78ff`. Migrações 028–031 aplicadas, readiness pronto, Minhas Consultas HTTP 200, autenticação por e-mail habilitada e três ofertas pausadas. O lote CredPro ficou disponível para sessão avulsa, sem execução no pré-deploy.

### Conciliação autorizada e cache de identificação

O saldo de R$ 25,00 informado pelo responsável usa o horário de registro de 15/12/2026 às 23:50:06 UTC. A migração registra a referência `PLACADATA_RECONCILIATION_REFERENCE` de modo idempotente e utiliza o horário informado em `PLACADATA_BALANCE_AS_OF`. Depois do primeiro registro, usar a CLI para alterações posteriores. O cache Placadata de identificação usa 30 dias. A prévia depende da reserva, do preço por grupo e da validação operacional do Turnstile. O orçamento autorizado para testes Placadata é cumulativo de R$ 5,00 e separado das aprovações para vendas reais. Ver [vendor-evaluation.md](vendor-evaluation.md) para a sensibilidade comercial.

### Reembolso por análise manual

A fila operacional usa o indicador de pedidos pagos sem relatório em `scripts/analytics/alerts.sql`. Para cada caso, conferir pedido, pagamento, situação do job e estado da reserva do fornecedor. Uma cobrança incerta exige conciliação antes de qualquer reprocessamento que possa gerar nova cobrança. Se a decisão for reembolsar, registrar a justificativa e o identificador do pedido no atendimento e executar a ação no painel do Mercado Pago. O webhook de pagamento revoga a entrega após a confirmação do estorno. Relatórios parciais devem discriminar informações indisponíveis e seguir revisão do atendimento. O fluxo administrativo integrado para registrar decisões continua pendente.

### Revisão de segurança

Modelo de ameaças, correções e limitações em `SECURITY.md`. Validados builds e testes offline em ambos os serviços. PostgreSQL descartável foi usado para migração 032, concorrência, autorização por e-mail e reservas com fornecedores simulados. Nenhuma compra, consulta tarifada ou carga contra produção foi executada.

### Segunda rodada de hardening

CSP com nonce testada em HTTP local. Circuit breaker e limites da fila paga implementados nos caminhos descritos em `SECURITY.md`. PostgreSQL 17 descartável validou migração 033, concorrência, OTP, isolamento de pedidos, orçamento e circuito por fornecedor. Gitleaks e auditoria npm sem achados nos escopos executados. Backup sintético restaurado. A liberação do Gratuito ainda exige desafio Turnstile e consulta real dentro do orçamento autorizado. A administração do PostHog fica com o responsável.

O teste final da prévia usa o formulário da vitrine com o Turnstile padrão. Enquanto `VEHICLE_PREVIEW_PILOT_EMAIL` estiver configurada e o PostgreSQL ainda não registrar o retorno em cache, somente o e-mail verificado correspondente pode consultar. O piloto admite no máximo uma chamada Placadata sob as reservas existentes. Uma consulta bem-sucedida com gravação no cache, seguida pela mesma placa com novo desafio aceito, libera a prévia automaticamente. `VEHICLE_PREVIEW_ENABLED=false` mantém o bloqueio de emergência. As rotas do diagnóstico temporário foram removidas.

### Remodelação da prévia e conversão

A prévia gratuita apresenta placa, marca, modelo e ano-modelo. As linhas bloqueadas indicam o plano correspondente e levam à oferta na mesma página, sem consultar fornecedores. Não há ativos autorizados no contrato público para mostrar imagens ou logos. O checkout usa o preço oficial e mantém os controles de disponibilidade existentes.

A instrumentação acrescenta `field` e `cta_source` aos eventos existentes. Os eventos server-side `checkout_started` e `payment_approved` podem conter `first_cta_field` e `last_cta_field` quando há consentimento. O mesmo pedido conserva uma única atribuição para comparar primeiro e último clique sem duplicar a receita. Aplicar a migration 036 antes de publicar o frontend. Para rollback, reverter os serviços e conservar a coluna aditiva.

Validação local: 75 testes do backend e 8 do frontend, builds, typecheck e Chromium com mocks a 360 px e 1280 px. Nenhuma chamada tarifada.

### Operação comercial — 2026-12-17
Incremento na branch feature/operations-launch-20261217. Painel agregado e privado por flag, BFF e e-mail verificado autorizado; comparação, auxílio, exemplo, feedback consentido e e-mails HTML. A branch frontend parte da feature SEO para conservar aquela entrega. Ver docs/OPERATIONS.md. Testes offline isolados de autorização, escape de HTML e sanitização de feedback; sem execução de banco, build integral, integração ou deploy nesta sessão. Não houve tráfego de fornecedores, pagamentos, e-mails ou alteração de configuração real.

### Preparação de integração — 2026-12-17
Branches de operação comercial comparadas com release/commercial-v1, sem divergência na base no momento da conferência. Configuração administrativa e contato de atendimento provisionados no Railway sem redeploy; a feature administrativa permanece desativada. Não registrar o endereço administrativo nem valores de segredos neste arquivo.
Revisão adicional: tipagem estrita do escape HTML, limitação do painel após autorização, revogação local de analytics mesmo em caso de falha remota, DNT e classificação de referência interna. Sete testes unitários isolados aprovados nos dois repositórios (SEO, autorização, escape e sanitização). Build completo, SQL em PostgreSQL descartável e testes de integração não executados. Não há resultados de CI disponíveis nas branches verificadas; não confundir ausência de checks com aprovação.
Sequência: typecheck, build e testes offline em ambos, validar SQL agregado e isolamento administrativo em ambiente local descartável; integrar backend antes do frontend; manter flags administrativas e comerciais desligadas até aceite; somente depois configurar indexação com o domínio definitivo e Search Console. Validar CredPro exclusivamente em sandbox com a chave existente, confirmando ambiente e preço/cobertura antes de autorizar vendas; não repetir solicitações tarifadas. Precificação depende da aprovação do responsável e custo real. Termos e privacidade dependem de identificação jurídica e revisão de retenção. Atendimento público deve ter recebimento confirmado pelo responsável. Sem pagamentos, envios, consultas tarifadas ou alteração de domínio neste incremento.

### Incremento de implementação — 2026-12-18
Branch feature/operations-launch-20261217. Adaptador CredPro live em modules/vehicles/infrastructure/credpro-live.ts (256d756): somente chave live e flags de produção, consulta catálogo atual antes de criar, limite pelo custo reservado, identificação de pesquisa/placa/itens no polling e normalização de categorias; mensagens ou estruturas desconhecidas não são interpretadas como ausência. Não baixar PDF bruto nem persistir documentos da fonte. Contrato consultado em https://cred-pro.com/desenvolvedores/docs/pesquisas e /comecando. Componente recebe custo reservado e identidade do pedido (4d5088a); condição de financiamento rejeita múltiplos pagamentos aprovados (57cbacf). O adaptador não foi conectado ao fluxo público: checkout full continua bloqueado e worker full, snapshot e orçamento por fornecedor ainda precisam de integração. Triagem agregada e sem PII no snapshot (417cfeb) e frontend (6073803). Não existe reexecução administrativa. Não houve execução de testes, builds, chamadas ao fornecedor, pagamento, email, alteração de configuração, merge ou deploy. O responsável assumiu a validação como etapa posterior. Não alterar preços ou flags para liberar vendas.

### Histórico do Veículo — implementação 2026-12-18
Branch feature/operations-launch-20261217. Migração 038 (originalmente 037 em de1e459) registra a composição do pedido e os tetos separados, e estende as constraints de receipt para full. Checkout (af7cd6d), capabilities (4d2e4e4) e worker (6ae3269, a56cdb1) integram as duas fontes, sem alterar SKUs legados. O webhook existente enfileira generate-report após aprovação única no valor do pedido. O worker processa Placadata primeiro, CredPro depois; polling usa apenas a referência; cria relatório somente quando ambos os componentes estão prontos e há pagamento elegível. Reserva ainda não despachada pode ser encerrada sem cobrança; operação de criação ambígua permanece em revisão. Correção de ledger CredPro d9d8de9. Frontend 9c855b3 exibe dados técnicos e categorias de procedência e reutiliza impressão/PDF e Minhas Consultas. Dados pessoais e PDF bruto do fornecedor não são publicados. A oferta exige as cinco categorias anunciadas; a judicial é opcional se configurada.

Ativação posterior, não executada: aplicar migração 038; cadastrar preços vigentes por grupo em provider_pricing de ambas as fontes e conciliar saldo CredPro via provider-finance (movement credpro reconciliation) sem lançar saldo fictício; confirmar CREDPRO_API_KEY live, CREDPRO_MODE=live, VEHICLE_PROVENANCE_PROVIDER=credpro, FEATURE_CREDPRO_LIVE_ENABLED, COMMERCIAL_V2_CREDPRO_TERMS_APPROVED, CREDPRO_FULL_REPORT_ITEMS, CREDPRO_FULL_REPORT_COST_CENTS, parâmetros Placadata e orçamento pago GUEST_DAILY_PROVIDER_LIMIT_CENTS compatível com a composição. COMMERCIAL_V2_FULL_FULFILLMENT_APPROVED permite atender pedidos pagos; FEATURE_FULL_REPORT_ENABLED controla novas compras junto com os gates de checkout, COMMERCIAL_V2_FULL_APPROVED_PRICE_CENTS igual ao preço ativo no DB. Não ligar flags nem alterar preço antes de aprovação. Mudança de grupos/custo acima do contratado bloqueia execução e exige revisão manual. Não há nova notificação por e-mail: entrega privada segue Minhas Consultas e OTP, como Técnico. Não houve execução de testes, build, migração, pagamentos, chamadas externas, mudança de secrets, merge ou deploy. Validação posterior pelo responsável.

### Abertura do Raio-X

A migration 037 prepara o Raio-X de R$ 12,90 com os grupos Placadata placa e ficha, com teto de R$ 0,60. O checkout exige configuração de produção, orçamento, saldo e worker com heartbeat. O Completo ainda não tem checkout público nem worker de entrega conectado. Validação local com 75 testes unitários, build e typecheck.

### Consolidação de release — 2026-12-18
Merge autorizado da feature de operações com a liberação do Raio-X. Preservada a migração 037_technical_launch.sql e renumerada a migração do Histórico para 038_full_order_quotes.sql. O checkout do Histórico já está conectado em código, mas segue fechado por configuração e produto inativo. Raio-X mantém preço e limites existentes. Não há alteração de variáveis, preços ou credenciais, nem consulta tarifada. Validação funcional fica para o responsável; deploy será acompanhado no Railway.

## Proteção contra amplificação de telemetria — 2026-12-19

- Eventos operacionais de segurança (Turnstile, rate limit, circuit breaker, OTP inválido e autorização negada) têm limite de cinco envios por janela móvel de 60 segundos, por tipo e por processo. O máximo conjunto é 25/min por processo para esses cinco tipos; não é teto global da conta PostHog. A aplicação continua aplicando os controles e rejeitando cada requisição normalmente.
- Os painéis PostHog mostram sinais observados, não uma contagem exata de tentativas durante floods. Eventos financeiros e contabilidade PostgreSQL não passam por esse limitador. Sem filas, sem chamadas adicionais ao banco e sem identificadores de usuário no limitador.
