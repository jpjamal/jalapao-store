# 073 — Crédito grátis de Ads no resultado e separação entre itens (P1)

Pedido do dono (17/12/2026): o crédito grátis que a Shopee dá para Ads também paga anúncios, mas o Resultado do negócio
descontava o gasto inteiro. E nas listas e gráficos de barras não dava para saber se a linha de apoio era do item de cima
ou do de baixo.

## Critérios

- **073-C1** Quando há extrato de Ads com crédito grátis desde a data inicial do canal, o Resultado do negócio soma esse
  crédito de volta, e o cartão mostra a linha "Crédito grátis da Shopee usado nos Ads".
- **073-C2** O crédito grátis abatido nunca passa do gasto com Ads do canal.
- **073-C3** Sem a categoria das recargas escolhida, ou com crédito anterior à data inicial, nada é abatido.
- **073-C4** Cada item de lista com mais de uma linha e cada barra de gráfico em lista fica entre linhas divisórias, com o
  nome do item em destaque no começo do bloco. A linha divisória tem pelo menos 2:1 de contraste com o cartão, nos dois
  temas (antes: 1,3:1 no escuro e 1,4:1 no claro).
- **073-C5** Nas tabelas largas, linha sim, linha não ganha fundo leve; no celular o cartão de cada linha usa a mesma cor
  de divisória.

## Suposições

- O crédito grátis é usado antes de vencer, então o recebido desde a data inicial conta como usado (limitado ao gasto).
- Os relatórios de Ads não separam gasto pago com crédito grátis; por produto, em Ads e lucro, o gasto continua cheio.

## Fora de escopo

Dividir o crédito grátis por produto; gráficos de colunas (Recharts), que não têm lista de itens.

## Validação (17/12/2026, local)

| Critério | Prova | Resultado |
|---|---|---|
| 073-C1 | `test_073_c1_bonus_abate_o_gasto`; `resultAccount` em `lib.test.ts`; navegador: linha no cartão da Visão geral | ok |
| 073-C2 | `test_073_c2_bonus_nunca_passa_do_gasto` | ok |
| 073-C3 | `test_073_c3_sem_categoria_ou_antes_da_data_inicial_nao_abate` | ok |
| 073-C4 | navegador com dados inventados, Ads e lucro: 8 itens com linha de 1 px (`#6a523a` escuro, `#c4ae90` claro); contraste medido com `checar_tokens.py`: 2,42:1 e 2,11:1 | ok |
| 073-C5 | navegador: Pedidos no computador, temas claro e escuro | ok, conferido na imagem |

Checagens gerais: 705 testes do backend (SQLite) ok, `makemigrations --check` sem mudança, ruff sem erro, contrato da API
sem mudança; frontend com `tsc` e `eslint` sem erro (12 avisos antigos), 113 testes do vitest e `next build` ok; 360 px sem
rolagem lateral em Ads e lucro.

Não verificado: suíte no PostgreSQL (roda no deploy), leitor de tela, todas as telas com lista uma a uma no navegador
(conferidas Visão geral, Ads e lucro e Pedidos).
