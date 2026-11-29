# Plano

Pré-requisito: spec 045 (Recharts instalado, `chart-card.tsx`, tokens `--chart-*`). Para o item 4, specs 042/044
(data da venda).

**Barra de composição (ferramentas)**
- `shared/components/charts/composition-bar.tsx`: recebe `parts: {label, value, kind: "cost"|"fee"|"profit"}` e
  `total`; desenha em SVG próprio (uma barra só não precisa de biblioteca), com rótulos e legenda; `role="img"` e
  `aria-label` com a frase de conclusão ("Lucro de R$ 8,40, 21% do preço").
- `features/tools/lib/marketplace.ts`: função pura `composicaoPreco(resultado: ResultadoMarket)` que devolve as partes; teste.
- `features/tools/lib/custo3d.ts`: `composicaoCusto(resultado: Resultado3D)`; teste.
- `fees-calculator-page.tsx`: barra do canal da aba + barra do outro canal com o mesmo preço ("Comparar com …").
- `printing-cost-page.tsx`: barra abaixo do resultado.

**Caixa**
- `finance/services.py`: `monthly_cash(hoje)` (12 meses, `TruncMonth("occurred_on")`, entradas e saídas) e
  `outflow_by_category(de, ate)`. Rota `GET /cash/summary?de=&ate=` (ação no `CashViewSet`, mesma permissão de
  ver o Caixa). Testes.
- `features/finance/components/cash-monthly-chart.tsx` e `cash-category-chart.tsx` com `chart-card.tsx`.

**Produto**
- `catalog/api/views.py`: ação `GET /products/{id}/sales-by-month` (6 meses, `SaleItem` de vendas confirmadas e não
  excluídas, agrupado pela data da venda). Teste.
- `features/catalog/components/product-sales-chart.tsx` na `DetailDialog` do produto, carregado só ao abrir.

**Cores**
- Reusar `--chart-1` (destaque, lucro/entrada), `--chart-2` (saída) e `--chart-muted` (partes de custo) da spec 045;
  conferir com o verificador de paleta nos dois temas.
