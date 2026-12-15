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

## Finalização comercial — evidência e limites da Placadata

| Consulta | Contrato público | Evidência financeira |
|---|---|---|
| `GET /veiculo/{placa}?campos=placa` | Bloco de identificação por placa. A prévia pública projeta somente placa, marca, modelo e ano. | R$ 0,10 observado pelo responsável no teste anterior. |
| `GET /veiculo/{placa}` | Resposta completa padrão. O bloco `restricoes.itens` é a origem documentada para tipos de ocorrência. Descartar toda informação excluída do produto. A especificação pública não oferece seletor para solicitar exclusivamente leilão, sinistro e roubo/furto. `fichaCompleta` documenta histórico FIPE da versão. O retorno específico depende do veículo. | R$ 1,90 anunciado. Confirmar preço na conta, cobertura por categoria, direitos de exibição e regra de ausência. |
| `GET /veiculo/{placa}?campos=fipe` | Bloco opcional `fipeBrasil` de consulta FIPE à parte do retorno padrão. Não usado nesta oferta. | Referência anunciada de R$ 0,35. Não considerar automaticamente somada ao relatório. |

Se o relatório puder usar exclusivamente a resposta padrão a R$ 1,90, uma prévia e um relatório custariam R$ 2,00 de dados, antes de taxas e impostos. Usa-se o custo contratado do caminho efetivamente comercializado, incluindo cobranças ambíguas. A tarifa da versão paga permanece pendente. A API Placas segue como alternativa a R$ 0,03 de referência, sem recarga nesta etapa.

Os termos públicos da Placadata vedam revenda dos dados brutos e exigem tratamento conforme a legislação. A licença de apresentação e retenção do relatório transformado, chassi, cache e condições contratuais da conta dependem de confirmação escrita. A documentação não anuncia API de saldo. Registrar no painel a hora e o saldo conciliados para operar o envelope compartilhado e confirmar se há outros consumidores da mesma conta.

[OpenAPI](https://placadata.com/openapi.json) · [Documentação](https://placadata.com/docs) · [Histórico e ocorrências](https://placadata.com/api-restricoes-do-veiculo/) · [FIPE](https://placadata.com/api-fipe/) · [Termos](https://placadata.com/termos)

## Revisão comercial do Gratuito e Completo — 2026-12-11

| Consulta | Contrato público | Tarifa e confirmação |
| --- | --- | --- |
| Identificação Placadata | `GET /veiculo/{placa}?campos=placa` com `x-api-key`. Solicita o bloco de placa. A prévia só devolve placa, marca, modelo e ano-modelo. | R$ 0,10 anunciado e observado no piloto pelo responsável. A regra de cobrança de HTTP 404 permanece sem confirmação. |
| Histórico Placadata | `GET /veiculo/{placa}` com `x-api-key`. Anuncia identificação, chassi, cor, combustível, leilão, sinistro e roubo/furto em `restricoes.itens`, além de ficha com histórico FIPE. O fornecedor não documenta interpretação de lista vazia por categoria. | R$ 1,90 anunciado para a chamada padrão. Tarifa efetiva e cobertura da conta ainda não confirmadas. |
| FIPE Placadata | A página dedicada descreve valor do mês em `fichaCompleta.especificacoes.fipeMMYY` e série em `fichaCompleta.historicoFipe`. `fipeBrasil` é um bloco de referência opcional e requer `campos=fipe`. | R$ 0,35 anunciado para valor e histórico, mas o exemplo usa `campos=ficha` e a matriz comercial anuncia R$ 0,50 para ficha. Confirmar se valor atual e histórico estão incluídos no pacote padrão e com modelo e versão corretos. Nenhuma chamada extra inferida. |
| Identificação alternativa API Placas | `GET /v3/basico/{placa}` com Bearer, usando `API_PLACAS_KEY`. A seleção tem orçamento próprio da prévia, sem fallback. | R$ 0,03 de referência. Tarifa da conta e cobrança de falhas precisam de confirmação. Recarga mínima de R$ 50,00 informada pelo responsável. |

A especificação pública da Placadata lista somente o endpoint de consulta. O saldo pré-pago precisa ser obtido no painel pelo responsável. Registrar valor e instante UTC após confirmar os débitos e fazer conciliação manual quando houver uso da mesma conta fora do Placa Car. Os termos dizem que falhas por indisponibilidade da fonte não são debitadas, mas a aplicação mantém reserva quando não pode confirmar ausência de cobrança. [Documentação](https://placadata.com/docs) · [OpenAPI](https://placadata.com/openapi.json) · [Preços](https://placadata.com/api-consulta-veicular/) · [Histórico](https://placadata.com/api-restricoes-do-veiculo/) · [FIPE](https://placadata.com/api-fipe/)

A Placadata veda a revenda de dados brutos como base própria e exige base legal para as consultas. Os termos públicos não comprovam permissão para exibição pública, comercialização de relatórios transformados, cache ou retenção pelo Placa Car. As aprovações de exibição e cache são independentes. O cache de respostas fica desligado até autorização expressa. Confirmar também permissão específica para chassi e retenção dos relatórios pagos antes de ofertar esses dados. [Termos da Placadata](https://placadata.com/termos) · [Termos da API Placas](https://apiplacas.com.br/termos)

## CredPro no plano consolidado

A documentação pública confirma HTTPS com Bearer para `GET /v1/pesquisas/itens`, `POST /v1/pesquisas` e `GET /v1/pesquisas/{id}`. A criação retorna HTTP 202, identificador e estado `processando`. Os resultados vêm por item. Pode haver estorno de itens que falham na origem. A chave de teste usa os mesmos caminhos e a resposta esperada inclui `sandbox: true`. Nenhuma pesquisa de sandbox foi executada nesta etapa porque a variável `CREDPRO_SANDBOX_API_KEY` ainda não foi localizada no Railway.

O catálogo público documenta `placa_basica` (R$ 2,50), `bin_nacional` e `bin_estadual` (R$ 2,00 cada), `leilao` (R$ 5,50), `leilao_completo` (R$ 11,00), `foto_leilao` (R$ 14,40), `sinistro` (R$ 3,30), `roubo_furto` (R$ 5,00), `recall` (R$ 0,90), `gravame` (R$ 3,00), `renajud` (R$ 4,10) e `renainf` (R$ 4,15). São referências da página pública. A tarifa vigente vem do catálogo autenticado. Bases e pacotes com dados de proprietário exigem revisão de escopo e descarte de campos pessoais.

Uma combinação de referência de leilão simples, sinistro, roubo/furto, recall, gravame e Renajud soma R$ 21,80 na CredPro. Incluir fotos elevaria esse subtotal para R$ 36,20. No preço provisório de R$ 39,90, sobrariam apenas R$ 3,70 para Placadata, taxas e demais custos no segundo cenário. Confirmar a equivalência de cobertura antes de contratar itens que se sobrepõem. O sandbox valida o contrato de integração. A cobertura e o preço de produção exigem confirmação separada.

[Pesquisas](https://cred-pro.com/desenvolvedores/docs/pesquisas) · [Autenticação e sandbox](https://cred-pro.com/desenvolvedores/docs/comecando) · [Veículo por placa e FIPE](https://cred-pro.com/desenvolvedores/docs/veiculos)

### Composição para avaliação comercial

| Plano | Escopo proposto | Custo de referência | Preço de referência | Contribuição bruta antes das demais despesas |
|---|---|---:|---:|---:|
| Gratuito | Identificação Placadata, um grupo mínimo | R$ 0,10 | R$ 0,00 | −R$ 0,10 |
| Técnico | Identificação, ficha e histórico FIPE, somente se os grupos forem necessários e cumulativos | R$ 0,95 | R$ 12,90 | R$ 11,95 |
| Completo | Técnico e a seleção CredPro de R$ 21,80 descrita acima | R$ 22,75 | R$ 39,90 | R$ 17,15 |
| Completo com fotos | Mesmo conjunto acrescentando fotos a R$ 14,40 | R$ 37,15 | R$ 39,90 | R$ 2,75 |

A composição preferida para validar é Técnico com os grupos mínimos que provem a versão e Completo sem fotos na oferta inicial. Os cenários usam referências, com exclusão de taxas Mercado Pago, tributos, suporte, consultas gratuitas sem conversão e estornos. Não somar o histórico FIPE à ficha se o contrato confirmar que ambos já são entregues pelo mesmo grupo. Confirmar os itens em sandbox, os preços e a licença antes de aprovar uma oferta.

### Revisão para a finalização operacional

O OpenAPI da Placadata consultado documenta `placa`, `ficha`, `manutencao`, `imagens`, `fipe` e `manual` como seletores de `campos`. A ficha já anuncia equipamentos, histórico de preços e avaliações. O exemplo `campos=placa` cobre a identificação e coincide com o caminho que custou R$ 0,10 no piloto. O documento não confirma `dados-basicos`, `historico-fipe`, `consumo`, `seguranca`, `avaliacoes` ou `fusiveis` como seletores independentes. Separar os preços mostrados no painel dos seletores efetivamente documentados.

- **Gratuito.** Usar `placa` enquanto for o grupo mínimo comprovado. Custo observado de R$ 0,10.
- **Técnico.** Validar `placa,ficha` como composição inicial, com R$ 0,60 de referência se os dois grupos forem cobrados separadamente a R$ 0,10 e R$ 0,50. Verificar a série FIPE da versão antes de acrescentar qualquer grupo. A aprovação depende de licença, tarifação e cobertura da conta.
- **Completo.** Partir do Técnico e avaliar leilão, sinistro, roubo/furto, recall e gravame no sandbox. Restrições e fotos dependem de cobertura e licença específicas. Conforme a tabela pública, esse conjunto CredPro soma R$ 17,70. O custo combinado seria R$ 18,30. As referências de R$ 12,90 e R$ 39,90 deixariam, respectivamente, R$ 12,30 e R$ 21,60 antes de taxas, tributos, estornos e aquisição. Subtrair também R$ 0,10 por prévia não convertida atribuída a cada compra. Confirmar tarifa real do Mercado Pago e conversão antes de definir preços.

[OpenAPI da Placadata](https://placadata.com/openapi.json) · [Pesquisas CredPro](https://cred-pro.com/desenvolvedores/docs/pesquisas)

### Catálogo autenticado do sandbox

A listagem autenticada retornou os 12 itens abaixo como aceitando somente placa. Os preços são as referências de produção devolvidas pelo catálogo, em reais. O acesso de catálogo não executou pesquisas por placa. Os campos abaixo vêm da documentação pública e aguardam validação pelos retornos sintéticos.

| Item | Campos documentados | Preço | Sobreposição e recomendação |
|---|---|---:|---|
| `placa_basica` | Identificação, chassi, motor e RENAVAM | 2,50 | Redundante com Placadata. |
| `bin_nacional` | Cadastro, situação e restrições | 2,00 | Sobrepõe cadastro e partes do RENAJUD. Exige revisão de privacidade. |
| `bin_estadual` | Débitos, financiamento e restrições | 2,00 | Sobrepõe gravame e restrições. Exige revisão de privacidade. |
| `leilao` | Histórico, lote, data e leiloeiro | 5,50 | Candidato inicial. Evitar contratar junto com leilão completo. |
| `leilao_completo` | Leilão, score e indício de sinistro | 11,00 | Avaliar como alternativa ao leilão simples e comparar com sinistro independente. |
| `foto_leilao` | Fotos quando disponíveis | 14,40 | Avaliar como adicional licenciado. |
| `sinistro` | Indício da base de seguradoras | 3,30 | Verificar diferença frente ao leilão completo. |
| `roubo_furto` | Histórico e ocorrências | 5,00 | Candidato inicial. |
| `recall` | Campanhas pendentes | 0,90 | Candidato inicial. |
| `gravame` | Financiamento e alienação | 3,00 | Candidato inicial, sujeito à licença. |
| `renajud` | Restrições judiciais, BIN, RENAINF e CSV | 4,10 | Evitar combinar automaticamente com BIN e RENAINF. |
| `renainf` | Infrações, órgão, data e valor | 4,15 | Avaliar somente se agregar dados licenciados à composição. |

`GET /v1/veiculos/{placa}` é a rota distinta de identificação com FIPE. O preço público anterior era R$ 0,12, fora dessa listagem. O lote sintético inclui essa rota e os itens de pesquisa. Não realizar recarga, troca de modo live ou pesquisa de proprietário nesta etapa.

[Pesquisas CredPro](https://cred-pro.com/desenvolvedores/docs/pesquisas) · [Veículo por placa e FIPE](https://cred-pro.com/desenvolvedores/docs/veiculos)

### Proposta comercial com sensibilidade de conversão

| Informação | Gratuito | Técnico proposto | Completo proposto |
|---|---|---|---|
| Identificação | Placadata `placa` | Incluída | Incluída |
| Ficha, equipamentos, cor, combustível e FIPE | Fora da entrega | `placa,ficha`, sujeito à validação de cobertura por grupo | Incluídos conforme a mesma cobertura |
| Procedência | Fora da entrega | Fora da entrega | Leilão, sinistro, roubo/furto, recall e gravame depois da validação |
| Consumo, manutenção e restrições adicionais | Fora da entrega | Avaliar custos e cobertura antes de prometer | Avaliar custos e cobertura antes de prometer |

Modelo ilustrativo de contribuição com tarifa Mercado Pago de 5%, R$ 1,00 de operação por relatório e R$ 0,10 por prévia sem conversão. A tarifa, a operação e a conversão são hipóteses. O catálogo autenticado confirmou os preços listados da CredPro. A combinação técnica de R$ 0,60 ainda é estimativa. O cálculo exclui impostos e estornos.

| Indicador | Técnico | Completo |
|---|---:|---:|
| Placadata estimada | R$ 0,60 | R$ 0,60 |
| CredPro por composição | R$ 0,00 | R$ 17,70 |
| Fornecedores | R$ 0,60 | R$ 18,30 |
| Preço sugerido | R$ 12,90 | R$ 39,90 |
| Tarifa simulada | R$ 0,65 | R$ 2,00 |
| Operação simulada | R$ 1,00 | R$ 1,00 |
| Conversão de 1%, prévias sem compra R$ 9,90 | R$ 0,76 (5,9%) | R$ 8,70 (21,8%) |
| Conversão de 5%, prévias sem compra R$ 1,90 | R$ 8,76 (67,9%) | R$ 16,70 (41,9%) |
| Conversão de 10%, prévias sem compra R$ 0,90 | R$ 9,76 (75,6%) | R$ 17,70 (44,4%) |

A versão Completo sem fotos preserva R$ 14,40 de contribuição em relação à composição com fotos. A inclusão de fotos pode ficar condicionada a um adicional aprovado.
