# Roadmap — 2026-12-09

Release inicial implantado no Railway em 2026-12-09, com demonstração usada enquanto a consulta real estiver indisponível. Os estados distinguem implementação de validação. Os commits e comandos executados constam no HANDOFF.md.

## Ondas de entrega

- **Onda 1 · Identificação e impressão do relatório** — Implementado e publicado. A Procedência exibe placa, marca, modelo e ano-modelo da consulta vinculada ao pedido, com data e fonte quando disponíveis. O relatório privado e a demonstração oferecem impressão e salvamento em PDF pelo navegador. Status da publicação no HANDOFF.md.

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
| 16 Integration tests | Adiado | Rodada conjunta no Railway atual com Mercado Pago sandbox e pedidos segregados por modo. Credenciais, notificações e entrega ainda pendentes. |
| 17 E2E tests | Parcial | Fluxo e falhas de Procedência passaram em PostgreSQL local com provedores simulados. Homologação dos provedores reais pendente. |
| 18 Vendors/contracts | Bloqueado | Aguardar contratos ou amostras aprovadas, preços, cobertura, semântica dos campos e direitos de uso. |
| 19 Vehicle credentials | Parcial | Chave Placadata cadastrada pelo responsável. Custo de 95 centavos configurado. Nenhuma chamada real nesta etapa. |
| 20 MP placeholders | Parcial | Nomes MP_ACCESS_TOKEN e MP_WEBHOOK_SECRET presentes no Railway. Valores e ambiente da conta seguem sem validação. |
| 21 MP collector ID | Bloqueado | MP_COLLECTOR_ID ausente na configuração inspecionada. Confirmar identificador da conta em homologação. |
| 22 Resend | Bloqueado | User config |
| 23 Security env | Bloqueado | Responsável deve substituir os valores provisórios de OWNER_LOOKUP_TOKEN e REQUEST_GUARD_SECRET no backend. |
| 24 Terms/privacy | Parcial | Minutas existentes aguardam revisão do responsável, canal de titular e política final de retenção. |
| 25 Margin | Parcial | Regras por plano e adicionais registradas. Aguardar custos, cobertura, condições contratuais e taxas reais. |
| 26 Branch consolidation | Parcial | Branches de desenvolvimento publicadas e commits de runtime fixados no Railway. Consolidação de release segue pendente. |
| 27 Deploy | Implementado | Frontend 55d3897 e backend a20c808 implantados com a consulta privada. Demonstração pública disponível. |
| 28 Public domain | Adiado | O frontend usa o domínio Railway existente. O backend permanece privado. Domínio personalizado é uma etapa separada. |
| 29 Live enablement | Bloqueado | Pré-check e roteiro de liberação publicados. Falta homologação real dos provedores, worker e autorização comercial. |
| 30 Production validation | Parcial | HTTP 200 na página privada e HTTP 403 sem acesso válido em produção. Consulta real aguarda o responsável. |
