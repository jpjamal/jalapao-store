# Validação

## Critérios (29/11/2026)

| Critério | Prova | Resultado |
|---|---|---|
| 044-C1 | `apps/sales/tests/test_datas_venda.py::test_044_C1_…`: sem data, a venda fica com hoje; com ontem, grava ontem; amanhã, 400 com "A data da venda não pode ser futura.". A regra e o campo do cadastro já tinham saído com a spec 042; o teste é desta spec. | ok |
| 044-C2 | Quatro testes com o Mercado Livre de mentira dos testes da spec 015: "2026-09-20T10:00:00.000-03:00" grava 20/09; "2026-11-15T01:30:00.000Z" (ainda dia 14 em São Paulo) grava 14/11; "2026-11-14T23:30:00.000-04:00" (já dia 15 em São Paulo) grava 15/11; pedido sem data grava hoje. Função `dia_do_pedido` em `integrations/services/mercado_livre/pedidos.py`. | ok |
| 044-C3 | `POST /sales/{id}/receive/` com `received_on` grava o lançamento do Caixa com essa data; sem data, hoje; amanhã → 400 "O recebimento não pode ter data futura."; antes da venda → 400 "O recebimento não pode ser antes da data da venda.", e a venda continua a receber, sem lançamento. | ok |
| 044-C4 | Venda de 10 dias atrás recebida há 5 dias: corrigir a data para 4 dias atrás é recusado ("A data da venda não pode ser depois do recebimento."); para o próprio dia do recebimento e para antes, aceita. | ok |
| 044-C5 | Navegador, app local em Docker (`localhost:8080`, reconstruído com este código): o cadastro tem "Data da venda" (desde a 042); "Marcar como recebida" abre a janela "Recebido em", com hoje preenchido e o campo limitado da data da venda até hoje. Venda TESTE-044 de 28/11 recebida em 28/11: aviso "Recebimento registrado em 28/11/2026." e o Caixa com "Recebimento de venda" R$ 40,00 em 28/11/2026. Janela vista em 1366 px (claro) e 375 px (escuro), sem rolagem lateral. O teste de ponta a ponta da 049 passou pela janela nova ("login, registrar venda, receber e cancelar": ok). | ok |

## Checagens

- Suíte completa em PostgreSQL 17 descartável: **433 testes, 433 passaram, 0 ignorados** (9 novos).
- `ruff`, `manage.py check` e `makemigrations --check` aprovados (sem migração). OpenAPI regerado com PostgreSQL:
  só o corpo opcional `ReceiveInput` no `receive` (aditivo).
- Frontend: `lint` (0 erros), `typecheck`, `test` (32/32) e `build` aprovados.

## Decisões

- **Data do recebimento para a regra 044-C4:** o plano dizia comparar com o dia de `received_at` (a hora do
  clique). Com "Recebido em", o dinheiro pode ter entrado antes do clique; a regra compara com a data do lançamento
  de recebimento no Caixa (`receipt_day`), que é o que a spec chama de recebimento. Venda de líquido zero (sem
  lançamento) usa o dia do clique.
- `received_at` continua sendo a hora da ação (auditoria); a data do dinheiro fica no lançamento do Caixa.
- O cancelamento continua com a confirmação do navegador; a troca por janela própria é da spec 046.

## Não verificado

- Importação com a conta real do Mercado Livre (o teste usa o Mercado Livre de mentira da spec 015).
- Produção e celular de verdade.

## Percebi, mas não mexi

- Vendas importadas antes desta spec ficam com o dia do cadastro (a migração da 042 não sabe o dia do pedido),
  como a spec já previa: o dono corrige à mão as que importar.
- Na janela de pagamento de compra (spec 028) a data ainda é sempre hoje; a spec 028 deixou "escolher a data do
  pagamento" pendente.
