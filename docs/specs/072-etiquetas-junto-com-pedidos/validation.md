# 072 — Validação (17/12/2026, local)

| Critério | Prova | Resultado |
|---|---|---|
| 072-C1 | `test_072_c1_leitura_com_troca_comum_acha_o_pedido`, `test_072_c1_numero_exato_vence_o_parecido`; `matchOrder` em `labels.test.ts`; navegador: etiqueta lida `…F9QSCWT` foi para `…F9Q5CWT` | ok |
| 072-C2 | `test_072_c2_troca_que_combina_com_dois_pedidos_nao_guarda`; `matchOrder` com dois parecidos | ok, nada guardado |
| 072-C3 | navegador com dados inventados: etiquetas antes da planilha, depois a planilha, Confirmar tudo; guardada sem digitar | ok |
| 072-C4 | `confirm.test.ts`; navegador: "com etiqueta" no pedido novo | ok |
| 072-C5 | revisão do código da lista de escolha | não testado no navegador |

Checagens gerais: 699 testes do backend no PostgreSQL 17 (todos ok), `makemigrations --check` sem mudança, ruff sem erro,
contrato da API sem mudança; frontend com `tsc` e `eslint` sem erro (12 avisos antigos), 112 testes do vitest e `next build` ok;
360 px sem rolagem lateral.

Não verificado: etiqueta real da Shopee lida em produção, escolha na lista pelo navegador, leitor de tela.
