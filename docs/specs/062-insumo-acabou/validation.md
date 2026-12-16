# 062 — Validação

| Critério | Prova | Resultado |
|---|---|---|
| 062-C1 a C6 | `supplies/tests/test_acabou.py` | ok |
| 062-C2, C3, C4, C5 | Chromium na cópia local com Postgres: compra de 2 rolos em 05/11, clique duplo em "Acabou" tirou 1, "dura cerca de 40 dias", selo "Comprar" com saldo 0 | ok |

**Checagens (15/12/2026):** 506 testes do backend ok (6 pulados no SQLite); 74 do frontend; `tsc` e eslint sem erro;
`makemigrations --check` sem mudança; spectacular sem aviso; migração 0011 aplicada no Postgres local; tela de 375 px
sem rolagem lateral.

Na mesma conferência, a tela da spec 061 abriu a aba com as 15 etiquetas.

**Não verificado:** produção; leitor de tela; dois cliques ao mesmo tempo em telas diferentes (só em sequência); tela de
categorias clicada (a regra foi testada pela API).
