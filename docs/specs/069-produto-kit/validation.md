# 069 — Validação (17/12/2026, local)

| Critério | Prova | Resultado |
|---|---|---|
| 069-C1 | `VendaDoKitTests.test_c1_vender_tira_cada_peca_e_o_custo_e_a_soma` | ok |
| 069-C2 | `test_c2_cancelar_devolve_as_mesmas_pecas_mesmo_com_o_kit_mudado` | ok |
| 069-C3 | os três `test_c3_*` (peça faltando, kit e a própria peça no mesmo pedido, peça inativa) | ok, nada sai pela metade |
| 069-C4 | `test_c4_kit_nao_recebe_entrada_de_estoque`, `test_c4_kit_nao_entra_em_outro_kit_nem_nele_mesmo`; navegador: kit sem "Registrar compra" | ok |
| 069-C5 | `test_c5_lista_mostra_quantos_kits_da_para_montar`; navegador: "dá para montar 3" no formulário e na lista | ok |
| 069-C6 | `KitNaImportacaoTests.test_pedido_com_kit_avisa_e_baixa_as_pecas` (planilha sintética) | ok |
| 069-C7 | os dois `test_c7_*` | ok |

Checagens gerais: 694 testes do backend no PostgreSQL 17 (todos ok), `makemigrations --check` sem mudança, ruff sem erro,
contrato `backend/docs/openapi.yml` gerado e validado; frontend com `tsc` e `eslint` sem erro (12 avisos antigos), 108 testes do vitest e
`next build` ok.

Não verificado: pedido real da Shopee com SKU de kit em produção, leitor de tela.
