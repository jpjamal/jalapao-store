# 075 — Tarefas

- [x] T1 Testes e domínio do número (normalizar, validar) — 075-C7
- [x] T2 Testes e modelos, migrações, casos de uso da venda — 075-C1..C6, C12
- [x] T3 Testes e API da venda, lista, busca e devolução — 075-C8, C9, C11
- [x] T4 Câmera compartilhada e seção da janela do pedido — 075-C10
- [x] T5 Tela Números de série com conferir devolução — 075-C8, C9
- [x] T6 Documentação, validação e índice

## Validação (18/12/2026)

| Critério | Como foi provado | Resultado |
|---|---|---|
| 075-C1 | `test_075_c1_grava_e_nao_duplica`; navegador: câmera falsa leu o GTIN do fone (ignorado) e dois S/N, sem repetir o mesmo quadro | ok |
| 075-C2 | `test_075_c2_nao_passa_da_quantidade` | ok |
| 075-C3 | testes de repetido em outro pedido, pedido cancelado e unidade devolvida revendida; navegador: "já saiu no pedido PED-100" | ok |
| 075-C4 | `test_075_c4_numero_de_outro_produto`, `test_076_c6_*` | ok |
| 075-C5 | `test_075_c5_desfazer_leitura_por_engano_apaga`, `test_075_c5_desfazer_com_historico_guarda`, fim de `test_076_c6_etiqueta_na_venda` (gerado fica); migração 0006 limpa as leituras desfeitas antigas (`test_limpa_leituras_desfeitas_antigas`); navegador: Desfazer tira da lista | ok |
| 075-C6 | testes de skip/unskip e limites; navegador: "1× sem número de série" | ok |
| 075-C7 | testes do domínio e do endpoint; vitest `serials.test.ts`; navegador: aviso de espaço no meio | ok |
| 075-C8 | `test_075_c8_busca_e_historico`; navegador: busca por "sn-a2" acha SN-A2 | ok |
| 075-C9 | testes de devolução e devolução repetida; navegador: "Confere… PED-100", registrar com observação, aviso muda para "devolvida" | ok |
| 075-C10 | navegador em 360 px (celular) e desktop; tela Números de série em 360 px tema escuro sem rolagem lateral; alvo do Desfazer 40 px | ok |
| 075-C11 | `test_075_c11_lista_de_pedidos_sem_consulta_por_pedido` (mesmo número de consultas com 0 e 3 pedidos a mais) | ok |
| 075-C13 | vitest `serials.test.ts` (o UPC real 900021505990, GTIN-13/14 e link ignorados; número que não fecha o dígito passa); navegador: câmera falsa leu GTIN do produto, UPC em ITF e link (ignorados), mostrou SN-A1 sem gravar, gravou ao confirmar e voltou a ler SN-A2 | ok |
| 075-C12 | `test_075_c12_pela_correcao_do_pedido` (corrigir de 3 para 1 com 2 lidos é recusado; de 3 para 2 zera o "sem número") | ok |

Checagens: backend 736 testes OK (7 pulados), `makemigrations --check` limpo, ruff limpo, OpenAPI validado sem aviso;
frontend tsc limpo, eslint 0 erros (12 avisos antigos), vitest 124 testes, `next build` com `/numeros-de-serie`.

Não verificado: leitura de S/N real em caixa de fabricante num Android (a câmera do teste é falsa); impressão em papel da
folha de etiquetas e leitura do QR impresso.
