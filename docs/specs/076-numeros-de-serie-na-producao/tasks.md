# 076 — Tarefas

Plano junto com a 075: [plan.md](../075-numero-de-serie-na-venda/plan.md).

- [x] T1 Testes e geração na produção (sequência por produto) — 076-C1..C3
- [x] T2 Testes e cancelamento da produção — 076-C5
- [x] T3 Testes e folha de etiquetas QR — 076-C4
- [x] T4 Opção na tela de produção, reimpressão na tela Números de série e no detalhe da produção — 076-C4, C6

## Validação (18/12/2026)

| Critério | Como foi provado | Resultado |
|---|---|---|
| 076-C1 | `test_076_c1_c2_sequencia_por_produto`; navegador: produção de 3 luminárias gerou LUM-LUA-0001 a 0003 | ok |
| 076-C2 | mesmo teste: segunda produção continua, outro produto tem a sua | ok |
| 076-C3 | `test_076_c3_*` (compra e opção desmarcada) | ok |
| 076-C4 | vitest `etiquetas-qr.test.ts` (um QR por número, igual ao QR gerado do número, texto escapado); navegador: folha abriu com 3 QR | ok |
| 076-C5 | `test_076_c5_cancelar_producao` (unidades "entrada cancelada", venda recusada) | ok |
| 076-C6 | `test_076_c6_*` | ok |

A opção já vem marcada quando a peça tem insumos cadastrados (impressa em 3D); dá para desmarcar.

Não verificado: impressão real e leitura do QR em papel.
