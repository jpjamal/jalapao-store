# Validação

## Critérios (29/11/2026)

| Critério | Prova | Resultado |
|---|---|---|
| 047-C1 | Medição em iframe de 375×812 px (cabeçalho e busca à vista): primeira linha da lista em Vendas 516 px, Produtos 466 px, Caixa 588 px, Estoque 488 px e Anúncios 723 px, todas antes de 812. Caixa começou em 1.208 px (o "Lançamento manual" vinha antes da lista) e passou a abrir por botão ("Novo lançamento"), pela regra 4 da spec. Ponta a ponta novo `filtros recolhidos no celular`: em 375 px, Canal escondido e busca visível; "Filtros" abre; escolher um canal mostra "Filtros (1)". | ok |
| 047-C2 | Medição em iframes de 768, 1024 e 1366 px em Produtos, Vendas, Caixa (duas tabelas), Estoque (duas), Anúncios, Compras e produção e Insumos: nenhuma página nem tabela rola para o lado e a coluna de ações fica dentro do cartão. Antes, em 768 px, Vendas rolava (636/632 px, ações fora). Colunas secundárias (somem entre 768 e 1279 px, ficam no cartão do celular e na janela da linha): Produtos — Categoria, Custo de referência, Custo médio; Vendas — Canal; Compras e produção e compras de insumo — Custo unitário (o Total fica); Insumos — Categoria e Por grama / por kg. Caixa e Estoque cabem sem esconder nada. | ok |
| 047-C3 | `inventory/tests/test_ajuste_motivos.py::HistoricoPaginadoTests`: `page_size=20` devolve 20 de 25 e a página 2 os 5 restantes; sem o parâmetro continuam 100; `page_size=500` para em 100. Navegador: Estoque abre sem formulário (botão "Ajustar inventário"), pede `page=1&page_size=20` e mostra 20 movimentações. | ok |
| 047-C4 | O botão "Filtros" tem `aria-expanded` e `aria-controls` (medido nas cinco telas); ao abrir, o foco vai para o primeiro filtro (Canal, em Vendas), conferido no ponta a ponta. | ok |

## Checagens

- Backend: suíte completa em PostgreSQL 17 descartável, **458 testes, 458 passaram, 0 ignorados** (2 novos);
  `ruff`, `check`, `makemigrations --check` (sem migração) e OpenAPI (só o parâmetro `page_size` em
  `GET /movements/`) aprovados.
- Frontend: `lint` 0 erros (12 avisos, os mesmos de antes), `typecheck`, `test` 43/43 e `build`; ponta a ponta 4/4
  (1 novo).

## Correção que veio junto (spec 046, já publicada)

Em Caixa, Compras e produção e Estoque, o envio do formulário declarava `const form = e.currentTarget`, que
escondia o `form` do `useFormErrors`. Com erro da API, `form.report(err)` era chamado no elemento HTML e o erro não
aparecia. O TypeScript não pegou porque `HTMLFormElement` aceita qualquer nome de propriedade. Renomeado para
`formEl` nos três. Conferido: ajuste de estoque com saída maior que o saldo mostra "Quantidade: Estoque
insuficiente … Disponível: 4." e nenhum erro no console.

## Decisões

- O `ListToolbar` separa sozinho a busca (`SearchBox`) do resto; no computador o bloco de filtros usa
  `display: contents`, então a barra fica igual. O número do botão sai dos hooks de lista (`activeFilterCount`,
  sem contar a busca).
- `page_size` só na rota de movimentações (`SizedPagination`, teto de 100); sem o parâmetro a resposta é a de antes.

## Não verificado

- Tablet de verdade (as larguras foram medidas no navegador, em iframes).
- Tema escuro nas larguras de tablet.
- Produção.

## Percebi, mas não mexi

- Estoque no celular ainda tem cerca de 8.900 px: a posição atual mostra um cartão por produto, sem paginação (a
  spec pediu só o formulário e o histórico).
- O erro de estoque insuficiente no ajuste vem como `quantity`, e o campo da tela se chama `delta`: o erro vai para o
  bloco do topo, não para o campo.
- Um `no-shadow` no ESLint teria pegado o `form` escondido; não liguei a regra porque avisaria em outros lugares.
- Dados de teste no banco local: insumo "Caixa teste 047" com uma compra e uma entrada TESTE-047 da Caneca 048.
