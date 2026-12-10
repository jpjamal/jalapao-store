# Tarefas

- [x] Testes de backend que falham primeiro (`test_preco_venda.py`): últimos preços por canal e geral, cancelada e
      excluída fora, empate (059-C1, C2); preço 0 recusado no registro e na correção, prévia e importação ML seguem
      aceitando (059-C5).
- [x] `last_prices()`, ação `last-prices` com schema, `SaleItemInput` e regra do zero na correção (`_edit_items`).
- [x] `check`, `makemigrations --check`, `spectacular --validate --fail-on-warn`, suíte do backend.
- [x] Teste de frontend `last-price.test.ts` (escrito junto com a função) (ordem da sugestão e textos, 059-C1).
- [x] `last-price.ts`, BFF e formulário: sugestão, troca de canal, caixinha, `min` 0,01 (059-C3, C4); correção com
      `min` 0,01.
- [x] `lint`, `typecheck`, `test`, `build`; ponta a ponta (o teste de venda marca a caixinha).
- [x] Conferir na cópia local em 390 e 1366 px, claro e escuro, e por teclado (059-C4, C6).
- [x] Verificação independente e `validation.md`; linha 059 no README das specs.
- [x] Commit e deploy (só quando o dono pedir).
