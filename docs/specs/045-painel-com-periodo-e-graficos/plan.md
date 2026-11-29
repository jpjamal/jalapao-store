# Plano

**Backend**
- `common/services/dashboard.py` (novo; a conta sai da view):
  - `period_bounds(periodo, de, ate, hoje)` → `(inicio, fim, inicio_anterior, fim_anterior)`. "Este mês" vai do
    dia 1 até hoje; o anterior tem o mesmo número de dias, terminando no dia antes do início.
  - `period_metrics(inicio, fim)` → faturamento, lucro, quantidade, ticket, margem (Decimal; margem `None` sem
    faturamento). Uma consulta com `aggregate` em `Sale` confirmada, `deleted_at` nulo, `sold_on` no intervalo.
  - `monthly_series(hoje)` → 12 itens `{mes: "2026-11", faturamento, lucro, parcial}` com `TruncMonth("sold_on")`,
    completando os meses vazios em Python.
  - `by_channel(inicio, fim)` → por `channel`, ordenado por faturamento.
  - `top_products(inicio, fim, limite=10)` → `SaleItem` agrupado por `product`: quantidade, faturamento
    (`unit_price × quantity`), lucro rateado. O lucro por produto usa `unit_price × quantity − cost_total` do item;
    desconto, taxa, frete e insumos da venda ficam fora (dizer isso no rodapé do gráfico: "lucro do item, antes de
    taxas e frete").
  - `attention(hoje)` → sem estoque (ativos com `stock.quantity == 0`), a receber há mais de 15 dias
    (`received_at` nulo e `sold_on < hoje − 15`), insumos ativos com `SupplyStock.quantity == 0` que aparecem em
    `ProductSupply` (embalagem padrão), `PrintingComponent` ou `PrintingFilament` de produto ativo.
  - `today_status()` → o que a view calcula hoje (saldo, a receber, estoque, resultado, lucro real) e
    `has_sales`.
- `common/api/views.py`: `DashboardView.get` lê `periodo`/`de`/`ate` (serializer de entrada: `de <= ate`, sem
  futuro, intervalo de no máximo 3 anos) e monta a resposta com os serviços; mantém certificado, autorizações e
  "a classificar". Resposta no `extend_schema` atualizada (campos novos; os antigos `product_count` e afins podem
  sair, pois só esta tela usa).
- Índice: o campo `sold_on` da spec 042 já nasce com `db_index=True` (visto no código em andamento da 042).
- Testes em `apps/common/tests/test_painel.py` com vendas montadas em datas fixas (`freezegun` não está no
  projeto: passar `hoje` como parâmetro dos serviços).

**Frontend**
- Biblioteca de gráfico: **Recharts**. Confirmar a versão estável no npm antes de instalar e travar a versão exata no
  `package.json`. Carregar os gráficos com `next/dynamic` (`ssr: false`) para não pesar a primeira tela.
- `features/dashboard/`:
  - `dashboard-page.tsx` só organiza os blocos e lê/grava o período na URL (`useSearchParams` + `router.replace`).
  - `components/period-picker.tsx`, `kpi-card.tsx` (valor, variação com seta e texto, linha de apoio),
    `monthly-chart.tsx`, `channel-chart.tsx`, `top-products-chart.tsx`, `chart-card.tsx` (título, subtítulo,
    "Ver como tabela", texto alternativo, estados vazio/carregando/erro), `attention-list.tsx`.
  - `types.ts` com o formato da API; `api.ts` com a chamada.
- Cores: tokens novos no `globals.css` só para gráfico (`--chart-1`, `--chart-2`, `--chart-muted`), nos dois temas;
  rodar `python ~/.claude/skills/visualizacao-dados/scripts/checar_paleta.py` com as cores e o fundo do cartão.
- `kpi-card` com `min-w-0`, número com `overflow-wrap:anywhere` e fonte que diminui em telas estreitas, para valor
  grande não estourar (achado 2).
- Eixo monetário com formato curto (`Intl.NumberFormat("pt-BR", { notation: "compact" })`); tooltip e tabela com
  `brl()`.

**Ameaças**
- Só leitura, mesma permissão de hoje (`catalog.view_product`, `sales.view_sale`, `finance.view_cashentry`).
- Entrada de período validada (sem intervalo gigante, sem data inválida) para não virar consulta pesada.
