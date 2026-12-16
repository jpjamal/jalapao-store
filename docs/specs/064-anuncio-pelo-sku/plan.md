# 064 — Plano

- `marketplaces/domain/sku.py`: regra pura. `read(code, skus)` devolve (sku, unidades ou nada); `looks_like_kit(title, variation)`;
  `code_for(sku, units)`.
- `services/links.py`: `learn_from_sku(channel)` roda depois de `learn`, na importação de pedidos; `overview` ganha `shop_sku` (o que
  colocar), `channel_sku` (o do pedido mais recente), `sku_status` e `suggested_by`.
- Resumo da importação ganha `by_sku`.
- Sem migração: `MarketplaceOrderLine.sku` já existe desde a 063.

## Ameaças

- SKU errado na Shopee baixar o produto errado: vendas e escolha do dono vêm antes; o produto aparece na conferência; a tela marca
  "diferente" (064-C5, C6).
- Kit baixar uma peça só: pergunta em vez de supor (064-C4).
