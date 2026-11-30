# Validação

## Critérios (29/11/2026)

| Critério | Prova | Resultado |
|---|---|---|
| 053-C1 | `features/tools/lib/marketplace.test.ts`: na Shopee, custo + comissão + taxa fixa + Ads + lucro = preço (R$ 50: comissão 10,00, taxa fixa 4,50, Ads 1,50); no Mercado Livre com prejuízo, as partes com o prejuízo negativo somam o preço e custo + taxas passam do preço exatamente pelo prejuízo; preço vazio não tem partes. A conta das taxas não mudou (`comissao` e `taxaFixa` entraram no resultado só separando o que já era `taxas`; os testes antigos passam). Navegador: R$ 50 com custo 10 e 3% de Ads → Shopee 24,00 de lucro e Mercado Livre 27,00, as duas barras na mesma escala; preço 20 e custo 18 → "Prejuízo" listrado depois da linha do preço nos dois canais. | ok |
| 053-C2 | `features/tools/lib/custo3d.test.ts`: filamento + componentes + energia + mão de obra + custos fixos + margem = preço final; partes zeradas saem. Navegador: 85 g, 4 h, mão de obra 5 → Filamento 9,78 + Energia 1,25 + Mão de obra 5,00 + Margem 16,02 = R$ 32,05. | ok |
| 053-C3 | `finance/tests/test_graficos_caixa.py` (4 testes): 12 meses com meses vazios em zero e o atual parcial; saídas por categoria no período, da maior para a menor, "A classificar" por último; a soma bate com a lista filtrada; sem permissão de ver o Caixa, 403. Navegador: novembro no gráfico (entradas 1.000.000.001.093,39, saídas 250,00) igual à soma da lista filtrada de 01 a 30/11 pela API. Rota nova `GET /cash/charts/` (a `cash/summary` antiga continua igual). | ok |
| 053-C4 | `catalog/tests/test_vendas_por_mes.py`: 6 meses pela data da venda; cancelada, excluída, de outro produto e fora da janela não contam; o mês atual é parcial; sem venda, total 0. Navegador: Caneca 048 com 1 unidade em nov/26 (a venda TESTE-051, cancelada, não conta). | ok |
| 053-C5 | Os quatro gráficos usam o `ChartCard` da spec 045 (título, subtítulo com métrica e período, conclusão para leitor de tela, "Ver como tabela"). Nada só por cor: barra de composição com legenda (nome, valor e %), nome escrito dentro do lucro e do prejuízo quando cabe, prejuízo listrado; Caixa com o saldo escrito com sinal em cima de cada mês; mês parcial com "*" (e listrado no produto). Cores medidas: partes da barra 3,15 a 10,12:1 contra o cartão e texto dentro delas 4,77 a 10,81:1 nos dois temas (`checar_tokens.py`). 375 px (escuro) e 1366 px (claro): página sem rolagem lateral na calculadora, no Caixa, no custo 3D e na janela do produto. | ok |

## Checagens

- Backend: suíte completa em PostgreSQL 17 descartável, **464 testes, 464 passaram, 0 ignorados** (6 novos);
  `ruff`, `makemigrations --check` (sem migração) e OpenAPI (só acréscimos: `cash/charts` e
  `products/{id}/sales-by-month`).
- Frontend: `lint` 0 erros, `typecheck`, `test` 51/51 (8 novos) e `build`; ponta a ponta 4/4.

## Decisões

- Rota nova `cash/charts` em vez de mudar a `cash/summary` (que a tabela "Por categoria" usa): sem quebrar contrato.
- A barra de composição é HTML (uma barra só não precisa de biblioteca); os gráficos de colunas do Caixa usam o
  Recharts da spec 045 (`ComposedChart`, com uma linha invisível só para pôr o saldo em cima de cada par).
- O mensal do Caixa ocupa a largura toda: com 12 pares de colunas, o saldo escrito só cabe a partir de ~560 px;
  abaixo disso ele fica na dica e no "Ver como tabela".
- Os gráficos do Caixa ficam depois da lista: no celular a primeira linha continua aparecendo sem rolar (047-C1).
- `ChartCard` e `BarList` saíram do painel para `shared/components/charts/`, para o Caixa e as ferramentas usarem.
- Os meses dos gráficos (painel, Caixa, produto) saem de um helper só, `common/domain/months.py`.

## Não verificado

- Leitor de tela de verdade.
- Tablet (768 px) nesta spec.
- Produção.

## Percebi, mas não mexi

- O verificador de paleta aponta pares da barra que se confundem para daltônicos (ex.: custo × lucro no claro, 1,18:1
  de luminância). Mitigado com o nome escrito no lucro e no prejuízo, as listras do prejuízo e a legenda com valores;
  uma paleta com mais passos de luminância deixaria as partes de custo distinguíveis só pela cor também.
- No banco local, o lançamento falso de R$ 999 bilhões da auditoria achata o gráfico mensal do Caixa.
- Na barra estreita do celular, as partes menores de 12% ficam sem número dentro (estão na legenda).
