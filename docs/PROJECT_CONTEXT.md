# Project context — Placa Car
Snapshot: 2026-12-09. Product: Brazilian vehicle lookup micro-SaaS for buyers evaluating used vehicles. No login required.
## Offer
- Free: plate identification, make/model/model year, FIPE reference history, technical specifications and comparable advertised prices when reliable and licensed. Total initial cumulative free provider spend capped at BRL 10 (1000 cents), including listings.
- Procedência: provisional BRL 12.90, indicators of auction, accident, theft and restrictions. Completo: provisional BRL 24.90, same categories plus detailed history where licensed and available. Prices and scope must be reviewed against actual vendor coverage, fees and margins before release.
- Distinguish found, not_found and unavailable. Missing data is not evidence of absence. Do not claim advertised prices are actual sale prices. Compare exact make/model/version/model year, deduplicate listings, minimum five samples; median, min/max and FIPE difference.
- Checkout Pro Mercado Pago (Pix/card). Email only, no account. Server confirms payment independently of redirect. Report private link valid 30 days if vendor terms permit. Deliver after confirmed payment and report generation. Recovery should work after browser session expires, without revealing whether an email/order exists.
## UX
Modern responsive automotive visual, not an unstyled prototype. Reference Personal MVP's modular UI architecture: Next.js, Tailwind 4, shadcn-style primitives, Radix, Lucide, class variance authority, clsx and tailwind-merge. Use new brand colors: navy #142b40, teal #087f83, light canvas #f4f7fa, white. Palette provisional. Keep accessibility, keyboard navigation, loading/error/empty states and mobile layout. No analytics or third-party traffic until explicitly approved.
## Release constraints
No public launch, live calls, charges, deploy or credential changes until explicitly authorized. Provider contracts, licenses, privacy, terms, pricing and actual build must be verified. Existing Railway resources may incur recurring charges even without new deployments.


## Direção comercial V1

A identificação básica será gratuita para o usuário após liberação autorizada. API Placas é a fonte preferencial, com custo interno e orçamento de prévia separados das vendas. O desbloqueio inicial será ofertado pelo Procedência quando cobertura, licença, custo e preço forem aprovados. A Básica existente continua na experiência anterior enquanto o modo V1 estiver desligado.

A jornada usa placa, validação antirrobô, identificação, categorias bloqueadas, planos na mesma página e compra vinculada a e-mail verificado. O relatório permanece disponível na área autenticada por até 30 dias a partir do pedido. Sessões e códigos legados preservam acesso conforme o contrato original.
