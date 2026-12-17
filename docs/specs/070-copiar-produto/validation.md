# 070 — Validação (17/12/2026, local)

| Critério | Prova | Resultado |
|---|---|---|
| 070-C1 | `test_c1_copia_tem_sku_novo_estoque_zero_sem_codigo_de_barras`; navegador: cópia com SKU novo e "Sem estoque" | ok |
| 070-C2 | `test_c2_nome_igual_ao_original_e_recusado`; navegador: "Troque o nome" | ok |
| 070-C3 | os dois `test_c3_*`; navegador: a cópia aparece com a foto | ok |
| 070-C4 | `test_c4_original_fica_igual` | ok |

Extra: foto do original que sumiu do armazenamento dá aviso e não cria nada (`test_foto_original_sumida_avisa_sem_criar_nada`).
Achado na conferência: antes disso dava erro 500.

Checagens gerais: 694 testes do backend no PostgreSQL 17 (todos ok), `makemigrations --check` sem mudança, ruff sem erro,
contrato `backend/docs/openapi.yml` gerado e validado; frontend com `tsc` e `eslint` sem erro (12 avisos antigos), 108 testes do vitest e
`next build` ok.

Não verificado: cópia de foto no armazenamento da VPS (SILO), leitor de tela.
