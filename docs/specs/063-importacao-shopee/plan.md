# 063 — Plano

## Contexto novo: `apps/marketplaces`

`integrations` fala com a API dos canais. `marketplaces` guarda o que o canal informou (pedido e Ads), venha de planilha ou de
API, e liga isso às vendas.

```
marketplaces/
├── domain/records.py        formato neutro: OrderRecord, AdsReportRecord (planilha hoje, API depois)
├── domain/orders.py         situação do pedido, líquido, sugestão de recarga
├── domain/ads.py            cobertura de períodos, divisão por dia, campanha da loja por anúncio
├── infrastructure/shopee/   orders_file.py (.xlsx) e ads_file.py (.csv) → records
├── services/                imports, links, orders (conferir e aplicar), ads, performance, channel
└── api/
```

**Extrato de Ads** (`infrastructure/shopee/statement_file.py`, `domain/recharges.py`, `services/recharges.py`): `AdsCredit` guarda só os
créditos (recarga, automática, grátis), com a posição entre os iguais do mesmo dia, o que torna o reenvio inofensivo. O vínculo com o
Caixa é calculado na hora, não gravado: lançar confere de novo com o canal travado. Rota `recharges`.

- **Modelos:** `ChannelSettings` (data inicial, % de recarga, categoria do Caixa, código da loja), `ImportBatch` (arquivo, hash,
  resumo, quem), `ShopListing` + `ListingTitle` (anúncio e os títulos que ele já teve), `ListingProduct` (variação → produto e
  unidades), `MarketplaceOrder` + `MarketplaceOrderLine`, `AdsReport` + `AdsSpend`.
- **`Sale` continua sendo a venda contábil.** Ganha `ads_withheld` (padrão 0): líquido = bruto − desconto − taxa − frete −
  recarga retida. `MarketplaceOrder.sale` liga o pedido a ela. Vendas atuais não mudam na migração.
- **`sales.services.apply_order_values`**: único caminho para completar venda existente. Grava `SaleRevision`, mantém itens,
  quantidades e custo. A taxa fecha a conta para o líquido escolhido; centavo de arredondamento fica nela, e o valor exato da
  Shopee fica no pedido.
- **Criar e cancelar** usam `create_sale` e `cancel_sale`, iguais à tela de Vendas. Chave `uuid5(canal:pedido)`.
- **Caixa:** escolher a categoria das recargas desliga `counts_in_result` dela, e a API do Caixa recusa religar enquanto estiver
  em uso. `business_result` subtrai `ads_expense()` = gasto importado − recarga retida das vendas recebidas (que já saiu do lucro).
- **Rotas** (`/marketplace/…`): `imports`, `reconciliation`, `reconciliation/apply`, `product-links`, `settings`, `performance`,
  `orders`.
- **Dependências:** `openpyxl` (ler `.xlsx`) e `defusedxml` (XML seguro; o openpyxl usa quando existe).
- **Telas:** `/importacoes` e `/ads`, no grupo Marketplaces, com `ChartCard`, `BarList`, `CompositionBar`, `KpiCard` e
  `PeriodPicker` que já existem.

## Ameaças

| Ameaça | Controle | Critério |
|---|---|---|
| Vazar dado do comprador | leitura por lista fechada de colunas; arquivo não é guardado; log só com contagens | C2 |
| Planilha maliciosa (zip gigante, XML com entidades, fórmula) | limite de 5 MB e 60 MB descompactado, 20 mil linhas, `defusedxml`, só valores | C1 |
| Venda ou baixa de estoque repetida | pedido único por canal, chave derivada do pedido, linha travada ao aplicar | C4 |
| Contar Ads duas vezes | categoria e gasto trocam juntos; recarga retida é descontada do gasto | C14 |
| Número errado da tela virar venda | a tela manda só pedido e ação; valores saem do banco | C4, C6 |
| Relatório repetido ou sobreposto | hash e regra de período | C12 |
| Usuário sem permissão | conferida por ação no servidor | C16 |
| Texto da planilha virar HTML ou fórmula | React escapa; nada é exportado para planilha | — |
