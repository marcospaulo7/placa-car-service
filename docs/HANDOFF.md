# Handoff — 2026-12-09

## Estado das branches

A etapa offline foi integrada localmente em `feature/offline-safety` (base `41752e4`) e `feature/offline-mvp` (base `4cc9ed0`). Os commits abaixo são do workspace Codex e ainda não foram enviados ao GitHub.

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
