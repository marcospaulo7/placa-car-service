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


## Direção comercial vigente — 2026-12-11

O catálogo para novas consultas tem dois planos. Gratuito (R$ 0,00) entrega placa, marca, modelo e ano. Completo (R$ 12,90) usa o produto interno `provenance` e exige evidência de cobertura, licença, capacidade e custo por campo antes da abertura de vendas. As outras ofertas descritas no histórico foram substituídas comercialmente. A leitura de compras anteriores permanece disponível conforme o contrato original.

Placadata é a fonte padrão de identificação e a opção de histórico para a oferta atual. API Placas é alternativa configurável para identificação. A consulta gratuita tem teto diário de R$ 5,00 e limite mensal independente. A aprovação de exibição e retenção do fornecedor é condicionante. O cache fica desligado até autorização.

A jornada oferece prévia, Turnstile, oferta na mesma página e acesso a Minhas Consultas por código numérico temporário no e-mail. O checkout Mercado Pago exige e-mail verificado. A conciliação no servidor libera o processamento. O acesso legado permanece disponível de acordo com as regras de cada pedido.

A publicação de código nos serviços existentes do Railway foi autorizada. Chamadas tarifadas de teste, pagamentos, recargas e novo ambiente continuam fora do escopo.
