# Tarefas

- [x] Dono confirmou o teto de R$ 1.000.000,00 (29/11/2026).
- [x] Testes que falham primeiro: Caixa com data futura (043-C1); teto em cada campo de dinheiro (043-C2, um teste
      parametrizado por rota e campo); teto na correção de venda (043-C3).
- [x] `MAX_AMOUNT` e `MoneyField`; trocar os campos de dinheiro de entrada.
- [x] `validate_occurred_on` no Caixa.
- [x] Suíte completa, `ruff`, `makemigrations --check`, `spectacular --validate --fail-on-warn` e `docs/openapi.yml`.
- [x] Frontend: `max` nos campos de dinheiro e na data do Caixa; `tsc` e `build` (043-C4).
- [x] Conferir no navegador: Caixa com data de amanhã e valor de 1.000.000,01 mostram o erro no campo.
- [x] `validation.md` com a evidência.
- [ ] Commit e deploy (só quando o dono pedir).
