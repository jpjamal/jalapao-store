# Validação

## Critérios (03/12/2026)

| Critério | Prova | Resultado |
|---|---|---|
| 056-C1 | `sales/tests/test_rateio_lucro.py`: um item leva o lucro da venda (59,42 − 23,68 com 1,34 de embalagem → 34,40); dois itens dividem 15 de custos da venda pelo valor (10 e 5); três itens iguais com 1,00 de custos fecham no centavo (7,67 + 7,67 + 7,66 = 23,00); itens sem valor dividem em partes iguais; sem itens, lista vazia. | ok |
| 056-C2 | `common/tests/test_painel.py`: o teste da spec 045 passou a esperar o lucro das vendas (caneca 40 + 12 = 52, luminária 10); teste novo com venda de vários itens (caneca 50, luminária 33), cancelada, excluída e fora do período, e a soma dos produtos igual ao lucro do período. Na cópia local: soma dos lucros por produto no ano R$ 678,40, igual ao lucro das vendas do ano; DUMMY ARANHA R$ 201,80, igual à soma à mão das vendas dele. | ok |
| 056-C3 | `dashboard-page.tsx`: nota "Lucro das vendas, já sem taxas, frete e embalagens. Em venda com vários produtos, esses custos são divididos pelo valor de cada item." | ok (código e build) |

## Checagens

- Backend: suíte completa em PostgreSQL 17 descartável, **474 testes, 474 passaram, 0 ignorados** (6 novos);
  `ruff`, `makemigrations --check` (sem migração) e OpenAPI (sem mudança: os campos da resposta são os mesmos).
- Frontend: `lint` 0 erros, `typecheck`, `test` 56/56, `build`.

## Decisões

- O lucro por produto é o lucro gravado na venda, sem refazer a conta da venda; o rateio só reparte o que é da venda
  inteira. Venda de um item fica exata.
- A conta saiu do SQL e foi para Python (uma consulta dos itens do período): a loja tem poucas vendas e o rateio por
  venda fica legível e testável. A constante `DECIMAL`, que só servia à conta antiga, saiu.

## Não verificado

- A nota no navegador: o navegador embutido não abriu o endereço local nesta rodada (acesso pendente). O texto foi
  conferido no código e o build passou.
- Venda com vários produtos com dados reais: nenhuma venda do ano tem mais de um item; o rateio foi visto só nos
  testes.
- Produção.

## Percebi, mas não mexi

- O ambiente Python de teste no scratchpad tinha perdido arquivos do Django (migrações do `auth`); foi recriado com
  `uv sync --frozen`.
