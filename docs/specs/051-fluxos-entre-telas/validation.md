# Validação

Spec entregue em partes: o item 1 (ajuste de estoque) junto com a 043, por ser rápido e proteger os dados; os itens
2 a 7 depois da 048. Esta página cresce a cada parte.

## Item 1 — ajuste de estoque sem compra nem produção (29/11/2026)

| Critério | Prova | Resultado |
|---|---|---|
| 051-C1 | `inventory/tests/test_ajuste_motivos.py`: entrada com "Compra / reposição" e "Produção 3D" recusada com a mensagem, também com maiúsculas e espaços a mais (4 subtestes), e o estoque não muda; contagem, devolução, perda, uso pessoal e saída com o motivo antigo continuam aceitos; movimento antigo com o motivo de compra continua na lista. No navegador: os motivos são Contagem de inventário, Perda / defeito, Uso pessoal e Devolução, com a linha "Comprou ou produziu? Registre em Compras e produção" (link para `/entradas`); pelo BFF, entrada com "Compra / reposição" → 400 com a mensagem. | ok |

Checagens: as mesmas da [validação da 043](../043-validacoes-do-caixa-e-valores/validation.md) (mesma rodada): suíte
completa em PostgreSQL com 420 testes, 420 passaram; `ruff`, `check`, `makemigrations --check`, OpenAPI, `typecheck`
e `build` aprovados. Estoque visto em 375 px (escuro), 768 px e 1366 px (claro), sem rolagem lateral.

Regra em `inventory/domain/adjustments.py` (`ADJUST_REASONS_BLOCKED`, `is_blocked_entry`), aplicada em
`MovementSerializer.validate`. O motivo é texto livre: a comparação ignora maiúsculas e espaços a mais; outros
textos com "compra" escritos à mão não são barrados (a spec cita só os dois motivos).

## Itens 2 a 7

Ainda não implementados.

## Não verificado

- O app pelo `docker compose` em `localhost:8080` com o usuário `auditoria` (ver a validação da 043).
