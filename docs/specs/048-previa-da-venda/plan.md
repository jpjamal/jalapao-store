# Plano

**Backend**
- `sales/services.py`: extrair de `create_sale` a parte que valida e calcula (produtos ativos e sem repetição,
  estoque suficiente, `outgoing_cost` por item, `sale_totals`) para `quote_sale(*, data)`, **sem**
  `select_for_update` e sem gravar. `create_sale` passa a chamar `quote_sale` dentro da transação (com os
  bloqueios de hoje) e segue gravando como antes, para as duas nunca divergirem.
- Custo dos insumos na prévia: função de leitura em `supplies/services.py` (`estimate_supplies_cost(lines)`) com a
  mesma regra de `consume_supplies_for_sale`, sem baixar.
- `sales/api/serializers.py`: `SalePreviewInput` = `SaleInput` sem `idempotency_key` e sem os campos de etiqueta;
  `SalePreviewOutput` com `gross`, `net`, `items_cost`, `supplies_cost`, `profit`, `margin` e
  `warnings: [{product_id, code, unit_cost}]`.
- `sales/api/views.py`: `@action(detail=False, methods=["post"]) preview`, permissão `sales.add_sale` (quem pode
  vender pode prever). Sem throttle novo: é leitura barata.
- OpenAPI regerado.

**Frontend**
- `features/sales/components/sale-summary.tsx` (novo): o resumo e os avisos; recebe a prévia.
- `sales-page.tsx`: chama `sales/preview` com `useDebounced` (400 ms) quando itens, desconto, taxa, frete ou
  insumos mudam; ignora resposta antiga (o mesmo cuidado da spec 049); mostra avisos ao lado do item.
- O resumo usa `aria-live="polite"` para o leitor de tela ouvir o novo lucro sem roubar o foco.

**Ameaças**
- A prévia expõe o custo médio dos produtos: mesma permissão de quem já vê o custo na lista de produtos e vendas.
