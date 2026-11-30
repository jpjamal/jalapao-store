# Validação

## Critérios (29/11/2026)

| Critério | Prova | Resultado |
|---|---|---|
| 054-C1 | `catalog/tests/test_margem_cobertura.py`: regra pura `margin` (35/18 → 48,6; 10/12,50 → −25,0; preço igual ao custo → 0,0; sem preço → None); na API, `margin` na lista e `ordering=margin`/`-margin` com o produto sem preço sempre no fim. Navegador: coluna "Margem (antes de taxas)" com "50,0%"; ordenar pela API devolve a ordem crescente. | ok |
| 054-C2 | Mesmo arquivo: `days_left` puro (11 em estoque, 14 vendidos → 47 dias; parado e sem estoque → None; constantes 60 e 15); na API, produto que vende: 7 em estoque e 14 vendidos em 60 dias → 30 dias (venda fora da janela, cancelada e excluída não contam); parado → 0 e None; sem saldo → None; o detalhe do produto traz o mesmo. Conferido à mão: DUMMY ARANHA tem `sold_60d` 9 e a soma da lista de vendas desde 30/09 também dá 9; 11 em estoque → 73 dias (11 × 60 ÷ 9). Estoque ordena por "Dura" na tela. | ok |
| 054-C3 | Produtos: coluna de margem, selo "Abaixo do custo" (texto e ícone) para margem negativa, "—" sem preço. Estoque: coluna "Dura" ("≈ 111 dias"), selos "Repor" (menos de 15 dias) e "Parado" (com saldo e sem venda em 60 dias), "—" sem estoque; o nome do produto abre a janela do produto. Janela do produto: "Margem antes de taxas: 58,3%" e "Ritmo de venda: Vendeu 1 em 60 dias, 0,02 por dia; 4 em estoque duram cerca de 240 dias." No celular (375 px) as duas colunas aparecem no cartão. Teste `features/inventory/coverage.test.ts` (selo, célula e texto por extenso) e o teste de selos da 052 cobre os três novos (texto e ícone). | ok |

## Checagens

- Backend: suíte completa em PostgreSQL 17 descartável, **468 testes, 468 passaram, 0 ignorados** (4 novos);
  `ruff`, `makemigrations --check` (sem migração) e OpenAPI (só acréscimos: `margin`, `sold_60d`, `days_left`).
- Frontend: `lint` 0 erros, `typecheck`, `test` 53/53 (2 novos) e `build`; ponta a ponta 4/4.
- Larguras: Produtos, Estoque, Vendas, Caixa, Compras e produção, Insumos e Anúncios sem rolagem lateral em 768 e
  1024 px; 375 px com as colunas novas no cartão.

## Decisões

- A margem é calculada na API duas vezes do mesmo jeito: anotada no banco para ordenar e pela regra pura
  (`catalog/domain/pricing.py::margin`) para a resposta, com uma casa.
- Vendidos em 60 dias vêm anotados na lista e no detalhe; depois de criar ou editar um produto, o serializer conta na
  hora (o objeto salvo não vem anotado).
- No tablet (768 a 1279 px) a célula da tabela ficou com 0,6 rem de respiro em vez de 0,8: com a coluna de margem,
  Produtos passava 9 px da largura em 768 px e a coluna de ações saía do cartão (regra da spec 047). As colunas
  novas são essenciais; "Custo de referência" continua secundária.
- Estoque não tem janela própria por linha: o nome do produto abre a janela do produto (`/produtos?ver=`, spec 051),
  que mostra a conta por extenso.

## Não verificado

- Tema escuro nesta spec.
- Produção.

## Percebi, mas não mexi

- Nenhum produto local tem margem negativa nem menos de 15 dias de estoque: os selos "Abaixo do custo" e "Repor"
  foram vistos só nos testes, não numa linha real.
- A lista de vendas aceita `status=confirmed` na consulta, mas o filtro de situação da tela não deixa escolher "só
  confirmadas não excluídas" junto com o produto e o período; a conferência à mão foi pela API.
