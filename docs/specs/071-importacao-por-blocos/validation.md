# 071 — Validação (17/12/2026, local)

| Critério | Prova | Resultado |
|---|---|---|
| 071-C1 | `EtiquetaPeloPedidoTests` (número da loja, número do marketplace, dois pedidos com o mesmo número); navegador | ok |
| 071-C2 | `test_c2_pedido_com_etiqueta_nao_muda`; navegador: "já tinha etiqueta" | ok |
| 071-C3 | `test_c3_numero_sem_pedido_ou_de_pedido_cancelado_nao_guarda`; navegador: pede o número | ok |
| 071-C4 | `labels.test.ts` (zip guardado e comprimido, ZPL sintético); o zip real baixado da Shopee abriu com 1 etiqueta (só contagem, sem ler o conteúdo) | ok |
| 071-C5 | `BlocosTests`; navegador: arquivo estranho recusado no Balanço, "Nenhum envio ainda" nos três blocos | ok |
| 071-C6 | navegador em 360 px | sem rolagem lateral |

A leitura do número na etiqueta (Labelary + OCR) é a mesma de antes; no navegador local leu os três números das etiquetas sintéticas.

Checagens gerais: 694 testes do backend no PostgreSQL 17 (todos ok), `makemigrations --check` sem mudança, ruff sem erro,
contrato `backend/docs/openapi.yml` gerado e validado; frontend com `tsc` e `eslint` sem erro (12 avisos antigos), 108 testes do vitest e
`next build` ok.

Não verificado: zip com dezenas de etiquetas (limite de pedidos por segundo do Labelary), impressão térmica real, leitor de tela.
