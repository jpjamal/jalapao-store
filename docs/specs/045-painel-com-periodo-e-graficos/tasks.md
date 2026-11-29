# Tarefas

Pré-requisito: specs 042 (campo da data da venda) e 044 (data certa na criação e na importação) entregues.

- [ ] Testes que falham primeiro: limites do período e anterior (045-C1), série de 12 meses com meses vazios
      (045-C2), canal e top 10 batendo com a soma (045-C3), lista de atenção (045-C4), validação da entrada.
- [ ] `common/services/dashboard.py` e a view usando os serviços.
- [ ] Suíte completa, `ruff`, OpenAPI.
- [ ] Instalar Recharts (versão exata confirmada) e criar os tokens de cor dos gráficos; rodar o verificador de
      paleta nos dois temas (045-C8).
- [ ] Componentes: seletor de período com URL, cartões com variação, três gráficos com "Ver como tabela" e texto
      alternativo, lista de atenção, estados vazio/carregando/erro (045-C5, 045-C6).
- [ ] Cartão "Comece pelo estoque" só sem vendas.
- [ ] `tsc` e `build`.
- [ ] Conferir no navegador em 375, 768 e 1366 px, claro e escuro, e só com teclado (Tab até "Ver como tabela")
      (045-C7). Conferir os números de um mês contra a lista de vendas filtrada no mesmo período.
- [ ] Atualizar `docs/architecture.md` (Valores gerenciais: margem, ticket, período anterior).
- [ ] `validation.md`.
- [ ] Commit e deploy (só quando o dono pedir).
