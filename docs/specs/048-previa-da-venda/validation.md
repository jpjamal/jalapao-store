# Validação

## Critérios (29/11/2026)

| Critério | Prova | Resultado |
|---|---|---|
| 048-C1 | `apps/sales/tests/test_previa_venda.py`: `POST /sales/preview/` devolve bruto 60,00, líquido 54,00, custo dos itens 25,00, insumos 2,00, lucro 27,00 e margem 45,0, sem gravar nada (mesma contagem de vendas, movimentos, lançamentos e movimentos de insumo; estoques iguais). Avisos `preco_zero` e `abaixo_do_custo` (com o custo por unidade). Sem permissão de vender: 403. | ok |
| 048-C2 | Para os mesmos dados, a venda criada logo depois tem o mesmo líquido, custo dos itens, custo dos insumos e lucro da prévia. A conta é uma só: `quote_sale`, usada pela prévia e pela criação (com trava dos produtos só na criação). | ok |
| 048-C3 | Desconto maior que o bruto, estoque insuficiente e produto inativo: 400 com as mesmas mensagens da venda. | ok |
| 048-C4 | App local em Docker: preço abaixo do custo (R$ 10 com custo R$ 12,50) mostra "Líquido R$ 10,00 − Custo dos produtos R$ 12,50 = Lucro previsto (margem −25%) −R$ 2,50", "Lucro negativo" e "⚠ Abaixo do custo (custo R$ 12,50 por unidade)." ao lado do item e no resumo; preço zero mostra "⚠ Preço zero: a venda não vai gerar receita."; desconto que zera o líquido mostra Líquido R$ 0,00 e lucro negativo. Confirmar com aviso funciona: a venda TESTE-048 foi gravada com líquido 10,00, custo 12,50 e lucro −2,50, iguais à prévia. Visto em 1366 px (claro) e 375 px (escuro), sem rolagem lateral. | ok |

## Checagens

- Backend: suíte completa em PostgreSQL 17 descartável, **448 testes, 448 passaram, 0 ignorados** (5 novos); a suíte
  de vendas existente passou sem mudança depois de extrair `quote_sale`. `ruff`, `check`, `makemigrations --check`
  (sem migração) e OpenAPI (só a ação nova) aprovados.
- Frontend: `lint` 0 erros, `typecheck`, `test` 35/35 e `build`; teste de ponta a ponta 3/3.

## Decisões

- Estoque insuficiente agora é conferido em `quote_sale` (antes só o `adjust_stock` recusava, depois de criar a venda
  dentro da transação). A mensagem e o campo do erro são os mesmos; o resultado para quem chama não muda.
- A prévia é pedida 400 ms depois da última mudança, pelo mesmo hook da spec 049 (resposta velha ignorada).
- A rota nova entrou na lista de rotas permitidas do BFF (`app/api/[...path]/route.ts`); sem isso a tela recebia
  "Rota não encontrada".

## Não verificado

- Leitor de tela de verdade (o resumo tem `aria-live="polite"`, conferido no DOM).
- Produção.

## Percebi, mas não mexi

- A correção de venda não tem prévia (fora do escopo da spec).
