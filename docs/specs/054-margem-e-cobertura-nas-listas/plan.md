# Plano

Pré-requisito: specs 042/044 (data da venda). Selos da spec 052, se já existir; se não, texto simples.

**Backend**
- `catalog/domain/pricing.py`: `margin(price, cost) -> Decimal | None` (regra pura, teste em `SimpleTestCase`).
- `catalog/api/views.py` (`ProductViewSet`): `annotate(margin=...)` com `Case/When` para preço zero e
  `ExpressionWrapper` em Decimal; `margin` em `ordering_fields`; campo `margin` no serializer de saída.
- `inventory/domain/coverage.py`: `WINDOW_DAYS = 60`, `REORDER_DAYS = 15`, `days_left(quantity, sold) -> int | None`.
- A "Posição atual" do Estoque usa a lista de produtos (`allProducts()` carrega todas as páginas de `products` e a
  tela ordena com `useClientList`). Então o mesmo `ProductViewSet` ganha
  `annotate(sold_60d=Coalesce(Sum("<itens de venda>__quantity", filter=Q(venda confirmada, não excluída,
  sold_on >= hoje − 60)), 0))` (conferir o `related_name` de `SaleItem.product`) e o serializer devolve
  `sold_60d` e `days_left` (calculado com `inventory/domain/coverage.py`). A ordenação de "Dura" é na tela, como as
  outras colunas dessa lista. Testes.

**Frontend**
- `products-page.tsx`: coluna "Margem (antes de taxas)" (`SortableTh`), selo para negativa; na janela, a margem.
- `stock-page.tsx`: coluna "Dura", selos "Repor"/"Parado"; texto por extenso na janela.
- No tablet, as colunas novas são essenciais (spec 047): "Custo de referência" continua secundária.
