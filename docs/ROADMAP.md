# Roadmap — 2026-12-09
Release inicial implantado no Railway em 2026-12-09, com demonstração usada enquanto a consulta real estiver indisponível. Os estados distinguem implementação de validação. Os commits e comandos executados constam no HANDOFF.md.
| Item | Status | Ação necessária |
|---|---|---|
| 1 Vehicle adapters | Parcial | Adaptadores mais conservadores, com preço e evidência testados offline. Confirmar versão canônica, cobertura dos planos e contrato dos fornecedores. |
| 2 Lookup endpoints | Implementado | Rota real implementada e protegida. A produção segue com consulta indisponível até configuração e aprovação do fornecedor. |
| 3 FIPE/technical/market | Parcial | Cota acumulada compartilhada no código, FIPE sem referência conflitante e anúncios deduplicados. Confirmar equivalência de versões e validar transações. |
| 4 Partial refunds | Implementado | Estornos e duplicidade suspendem elegibilidade e trabalhos pendentes. Classificação testada offline. Migração 010 e transições em banco por validar. |
| 5 Commercial frontend | Implementado | Contrato id/url conferido no código e catálogo alinhado à liberação do checkout. Fluxo com Mercado Pago por validar quando autorizado. |
| 6 Report recovery | Implementado | Reenvio pelo e-mail do pedido sem sessão, resposta genérica e preservação do link original. Migração 009 por validar. |
| 7 Async executor | Parcial | Reserva de custo e validação de lease implementadas. Migrações passaram em PostgreSQL 17 isolado e no pre-deploy. Agendador privado pendente. |
| 8 Email recovery | Implementado | Fila de e-mail usa chave estável por envio, até quatro tentativas em uma hora. Confirmar janela de idempotência do provedor. |
| 9 UI | Implementado | Design system e demonstração estática conferidos no Chromium local, incluindo desktop, celular e foco com dados simulados. |
| 10 SEO | Implementado | Layout, robots e sitemap usam a mesma regra. Demonstração e páginas privadas ficam fora da indexação. Liberação depende de autorização. |
| 11 Security | Parcial | Limites em bytes no BFF, bloqueio de redirecionamentos e revisão dos gates. Validar ingressos confiáveis, configuração e fluxos integrados. |
| 12 Idempotency/concurrency/cost | Parcial | Reserva única por job e proteção contra repetição implementadas. Concorrência em banco e conciliação em ambiente autorizado por validar. |
| 13 LGPD | Parcial | Retenção remove o mesmo lote de relatórios e dados de entrega. Aprovar regras para pedidos, consultas vinculadas, backups e direitos dos titulares. |
| 14 Build/typecheck | Implementado | Build e TypeScript passaram nos dois repositórios com Node 24 e lockfiles npm. |
| 15 Unit tests | Parcial | 15 testes offline do backend e 5 do frontend passaram. Cobertura do fluxo comercial completo segue adiada. |
| 16 Integration tests | Adiado | Explicit authorization needed |
| 17 E2E tests | Adiado | Explicit authorization needed |
| 18 Vendors/contracts | Bloqueado | Aguardar contratos ou amostras aprovadas, preços, cobertura, semântica dos campos e direitos de uso. |
| 19 Vehicle credentials | Bloqueado | User config |
| 20 MP placeholders | Parcial | Real credentials only at authorized release |
| 21 MP collector ID | Bloqueado | User config |
| 22 Resend | Bloqueado | User config |
| 23 Security env | Bloqueado | User config |
| 24 Terms/privacy | Parcial | Minutas existentes aguardam revisão do responsável, canal de titular e política final de retenção. |
| 25 Margin | Bloqueado | Aguardar custos reais, tarifas de pagamento e cobertura de cada plano. |
| 26 Branch consolidation | Parcial | Branches de desenvolvimento publicadas e commits de runtime fixados no Railway. Consolidação de release segue pendente. |
| 27 Deploy | Implementado | Primeiro release estável no projeto Railway existente. Backend ad2f6c9 e frontend fff2a3c com status SUCCESS. |
| 28 Public domain | Adiado | O frontend usa o domínio Railway existente. O backend permanece privado. Domínio personalizado é uma etapa separada. |
| 29 Live enablement | Bloqueado | Explicit authorization |
| 30 Production validation | Parcial | Smoke HTTP da página inicial, demonstração, health do frontend e robots passou. Validação dos fornecedores e do fluxo comercial segue pendente. |
