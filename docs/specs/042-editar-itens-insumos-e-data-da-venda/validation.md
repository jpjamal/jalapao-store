# Validação

## Automatizada (29/11/2026)

`apps/sales/tests/test_editar_itens_insumos.py`: 21 testes, cada um com o ID no nome.

| Critério | Prova | Resultado |
|---|---|---|
| 042-C1 | diminuir devolve e recalcula; aumentar/adicionar pelo custo médio; remover devolve tudo (valor do estoque volta a R$ 100) | ok |
| 042-C2 | produto sem estoque junto com mudança de insumo: nada muda (versão, estoques, insumos, sem histórico) | ok |
| 042-C3 | venda sem item, produto repetido e produto novo inativo recusados | ok |
| 042-C4 | insumo a menos volta e o custo cai; volta primeiro o que saiu com custo; a mais baixa até onde tem; trocar e tirar tudo; filamento novo recusado; insumo que faltou é tentado de novo | ok |
| 042-C5 | criação com hoje, correção para o passado, futuro recusado; lista filtra e ordena pela data; migração preenche com o dia do registro | ok |
| 042-C6 | recebida: só a diferença (R$ 30) vai ao caixa; a receber: nada | ok |
| 042-C7 | histórico com quantidade, insumos e data antes/depois | ok |
| 042-C8 | cancelar depois de corrigir devolve produtos (valor exato), insumos (com a parte sem custo) e estorna o líquido corrigido | ok |
| 042-C9 | repetição não duplica; versão velha recusada | ok |
| 042-C10 | sem permissão de estoque/insumos: 403 sem efeito; só preço continua; API completa com permissão | ok |
| 042-C11 | tela, no navegador (abaixo) | ok |

- Suíte completa do backend: 412 testes, OK (6 ignorados, como antes). `makemigrations --check` sem pendência;
  `ruff check` aprovado; `spectacular --validate --fail-on-warn` aprovado e `docs/openapi.yml` regerado (sem
  `int64` falso). O corpo antigo da edição (só `id` e preço) continua aceito.
- Frontend: `tsc --noEmit` e `npm run build` aprovados.

## Ponta a ponta local (banco descartável)

- Venda de 16/11 com 2 canecas (R$ 30), 2 caixas e 2 sacos, lucro R$ 45,40. Na tela de edição: caneca de 2 para
  1, Luminária adicionada (1 × R$ 50), caixas de 2 para 1, sacos tirados, data 20/11/2026. O custo estimado mostrou
  R$ 2,00.
- Depois de salvar: itens Caneca 1 (custo R$ 5,00) e Luminária 1 (R$ 20,02); bruto R$ 80,00; custo R$ 25,02;
  insumos R$ 2,00; **lucro R$ 52,98**. Estoque: caneca 9 (voltou 1), luminária 2 (saiu 1); Caixa M 9, Saco 50
  (voltaram 1 e 2). A lista mostrou "20/11/2026".
- Nova correção pedindo 20 caixas com 10 no saldo: salva, com o aviso "Faltou saldo de insumo: Caixa M (pedido 20,
  baixado 10)".

## Relação com a spec 044

A 044 (auditoria de 29/11) pressupõe esta spec e usa o mesmo campo `sold_on`. Esta entrega já cobre a **data na
criação** (API e campo no cadastro), que a 044 lista em 044-C1 e em parte da 044-C5. Ficam para a 044: data do
pedido na importação do Mercado Livre, data do recebimento e a recusa de data da venda depois do recebimento.

## Não conferido

- Produção e celular.
- Concorrência real (duas correções ao mesmo tempo) em PostgreSQL: coberta pela versão da venda, mas sem teste de
  concorrência novo.
