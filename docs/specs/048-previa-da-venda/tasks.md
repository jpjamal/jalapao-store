# Tarefas

- [ ] Testes que falham primeiro (`apps/sales/tests/test_previa_venda.py`): não grava nada (048-C1), igual à venda
      criada depois (048-C2), mesmos erros (048-C3), avisos de preço zero e abaixo do custo.
- [ ] `quote_sale` extraído de `create_sale` (a suíte de vendas existente tem que continuar verde sem mudança).
- [ ] `estimate_supplies_cost`, serializers e a ação `preview`.
- [ ] Suíte completa, `ruff`, OpenAPI.
- [ ] `sale-summary.tsx` e a chamada com espera na tela de vendas (048-C4).
- [ ] `tsc` e `build`; conferir no navegador em 375 e 1366 px: preço zero, preço abaixo do custo, desconto que zera
      o líquido.
- [ ] `validation.md`.
- [ ] Commit e deploy (só quando o dono pedir).
