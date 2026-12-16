# 067 — Validação (16/12/2026, local)

| Critério | Prova | Resultado |
|---|---|---|
| 067-C1, C2, C10 | `test_balanco.FileTests` e o balanço real | ok: 40 pedidos e 23 recargas lidos; nenhuma recarga repetida com o extrato |
| 067-C3, C4, C6 | `SettleTests` e ensaio | ok |
| 067-C5 | `SettleTests` e ensaio | ok: os 6 pedidos sem pagamento, e só eles |
| 067-C7 | `UndoTests` | ok |
| 067-C8 | `ReceivablesTests` e ensaio | ok |
| 067-C9 | `SettleTests`, `UndoTests` | ok |

Ensaio em PostgreSQL com os pedidos do site (sem dados de cliente) e o balanço real: 35 recebimentos corrigidos, 6 de volta para A receber,
nenhuma falha, 0,5 s. Depois: 37 pagos (R$ 3.933,91), igual à soma do arquivo para eles (4.217,59 − 283,68 dos 3 que não estão na loja).
Repetir não muda nada.

O ensaio achou dois erros que os testes não pegavam, corrigidos e com teste: a linha de resumo real tem colunas depois do valor, e a
recarga retida que o extrato nega ficava no pedido quando o valor já estava certo.

Não verificado: produção, leitor de tela e o motivo dos R$ 0,49.
