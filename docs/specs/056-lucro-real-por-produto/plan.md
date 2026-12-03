# Plano

- `sales/domain/allocation.py`: `allocate_profit(lines, sale_profit)`; `lines` = `[(valor do item, custo do item)]`.
  Custos da venda = soma dos lucros dos itens − lucro da venda; cada item leva a parte proporcional ao valor,
  arredondada a centavo, e o último leva o resto. Teste em `SimpleTestCase`.
- `common/services/dashboard.py::top_products`: lê os itens das vendas do período (uma consulta, ordenada por
  venda), aplica o rateio por venda e soma por produto; ordem por faturamento e nome, 10 primeiros.
- `dashboard-page.tsx`: nota nova.
- `docs/architecture.md`: regra do lucro por produto.

## Ameaças

Nenhuma nova: só leitura, mesma permissão do painel.
