# Preliminary vendor evaluation — 2026-12-09
Public advertised prices, not negotiated or verified by actual requests.
Placadata https://placadata.com/api-consulta-veicular/ identification 10 cents, FIPE 35, technical 50, full 190. Confirm restrictions coverage and resale rights.
CredPro https://cred-pro.com/desenvolvedores/docs/pesquisas auction complete 1100 cents; not equivalent to a complete vehicle report.
Carpedia https://www.carpedia.com.br/desenvolvedores/consultas risk 625 cents, full 2960.
Dabra https://dabradata.com/docs/veicular/consulta-veicular vehicle 199 cents.
ZapCar https://zapcarconsulta.com.br/api-integradores full 3600.
Free identity+FIPE+technical estimated 95 cents, at most ten uncached lookups under cumulative 1000-cent cap, assuming prices and coverage confirmed.
No vendor selected or activated. Require contractual redistribution rights, coverage, billing rules, failure semantics, retention and test fixtures before implementation of live adapters. Do not expose owner identity.

## Revisão de procedência — 2026-12-09

O responsável confirmou no extrato da Placadata o débito de R$ 0,10 para uma consulta simples do piloto. Isso valida o custo observado da identificação, sem validar cobertura de histórico.

- Placadata anuncia alienação fiduciária, leilão, roubo/furto, sinistro e restrições administrativas no bloco `restricoes` da consulta completa, anunciada por R$ 1,90. A página documenta `restricoes.pendencias` e `restricoes.itens`, com exemplo de alienação fiduciária em status ativo. Confirmar o preço e a disponibilidade na conta, a licença de exibição, indicadores de cobertura, a interpretação de lista vazia e as regras de cobrança quando há falha. [Documentação pública](https://placadata.com/api-restricoes-do-veiculo/)
- CredPro anuncia itens separados para leilão (R$ 5,50), indício de sinistro (R$ 3,30), roubo/furto (R$ 5,00) e gravame (R$ 3,00). Esses quatro itens totalizam R$ 16,80, acima do preço provisório de R$ 12,90 do Procedência antes de taxas. Gravame cobre financiamento/alienação e não representa todas as restrições administrativas. O código atual do plano Procedência requisita só leilão e sinistro. [Documentação pública](https://cred-pro.com/desenvolvedores/docs/pesquisas)

Para validar um relatório privado, confirmar no painel o produto completo e o débito máximo. Usar, se disponível, uma amostra sem identificadores e com ocorrência conhecida para conferir a categoria e o status. Uma resposta vazia só sustenta ausência quando o fornecedor declara que a categoria foi efetivamente consultada.

## Outras APIs da CredPro

- **Placa com FIPE** — R$ 0,12 quando a resposta traz valor FIPE. Implementada como alternativa opcional, com valor de referência apresentado sem inventar mês ou série histórica. [Documentação](https://cred-pro.com/desenvolvedores/docs/veiculos)
- **Histórico** — a combinação atual do Completo (leilão completo, roubo/furto e gravame) soma R$ 19,00 pelos preços públicos, antes de taxas ou outras consultas. O Procedência da CredPro consulta só leilão e sinistro. O catálogo de venda deve refletir a cobertura validada e o custo real da conta. [Documentação](https://cred-pro.com/desenvolvedores/docs/pesquisas)
- **Opcionais futuros** — recall (R$ 0,90), Renajud (R$ 4,10) e fotos de leilão (R$ 14,40) são anunciados como itens separados. Simulação bancária custa R$ 0,20 por banco que responde e exige um fluxo próprio para dados pessoais e consentimento. Nenhum desses itens é acionado pelo produto atual. [Catálogo público](https://cred-pro.com/desenvolvedores/apis)

## Tarefa 4 — escopo e preço para homologação

- **Identificação simples.** Placa, marca, modelo e ano. O custo de R$ 0,10 foi confirmado no teste privado da Placadata. A política de acesso e a cota do piloto continuam vigentes.
- **Procedência — R$ 12,90, com Placadata.** Manter o preço cadastrado para a primeira homologação. Escopo de leilão, indício de sinistro, roubo/furto e restrições conforme a cobertura comprovada. A consulta completa da Placadata é anunciada por R$ 1,90. Sem essa confirmação e a licença de exibição, o plano segue inativo. O modelo opcional da CredPro com leilão e sinistro apenas não é equivalente. A composição anunciada com os quatro itens custa R$ 16,80 e fica acima de R$ 12,90 mesmo antes das taxas.
- **Completo — R$ 29,90 como preço de referência, sem alterar o catálogo.** Para uma oferta realmente diferente, o relatório precisa exibir informações adicionais verificadas, como ficha e histórico FIPE correspondentes à versão ou detalhes de leilão efetivamente disponíveis e licenciados. Hoje a apresentação dos dois planos usa as mesmas quatro categorias de evidência e a opção CredPro do Completo não exibe todos os detalhes do pacote. A combinação atual da CredPro custa R$ 19,00 pelo preço público, sem fotos. O preço cadastrado de R$ 24,90 fica inativo. Não cobrar a referência de R$ 29,90 até confirmar a diferenciação, os custos e a margem.

### Sensibilidade do preço

Valores em reais por pedido. A conta desconta uma identificação de R$ 0,10, a pesquisa anunciada e uma tarifa percentual simulada. A faixa de 5% a 8% é uma hipótese de cálculo, sem relação com o contrato do Mercado Pago. A sobra ainda exclui impostos, e-mail, infraestrutura, estornos e custo das identificações gratuitas que não viram compra.

| Cenário | Preço | Pesquisa e identificação | Sobra com tarifa de 5% | Sobra com tarifa de 8% |
|---|---:|---:|---:|---:|
| Procedência, Placadata | 12,90 | 2,00 | 10,25 | 9,87 |
| Procedência com quatro itens, CredPro | 12,90 | 16,90 | -4,65 | -5,03 |
| Completo, CredPro no preço atual | 24,90 | 19,10 | 4,55 | 3,81 |
| Completo, CredPro no preço de referência | 29,90 | 19,10 | 9,30 | 8,41 |

Se houver mais de uma identificação gratuita por venda, descontar o custo agregado por pedido. A margem de contribuição efetiva depende das tarifas da conta e do custo real confirmado na homologação.
