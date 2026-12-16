# 064 — Validação

| Critério | Prova | Resultado |
|---|---|---|
| 064-C1 a C7 | `marketplaces/tests/test_sku.py` (14 testes) | ok |
| 064-C1, C3, C4 | Chromium na cópia local com Postgres e planilha inventada: 2 anúncios ligados pelo SKU e os pedidos parados na conferência; "Kit com 3" sem quantidade perguntou, já com o produto preenchido | ok |
| 064-C6 | Chromium com os 12 arquivos reais: 16 anúncios para acertar e 2 certos; copiar funciona pelo botão, e a recusa do navegador é explicada | ok |
| Valores | Ensaio com os arquivos reais e os SKUs de produção: totais iguais aos de antes da mudança | ok |

**Checagens (16/12/2026):** 630 testes do backend no Postgres; 91 do frontend; `tsc`, ruff e eslint sem erro; `next build` ok; sem
migração nova; contrato OpenAPI regenerado; 360 px sem rolagem lateral; temas claro e escuro.

**Não verificado:** produção; leitor de tela; os campos SKU na Shopee, abertos com a conta da loja; anúncio sem variação na ajuda da
Shopee (a página só descreve o campo de cada variação). Nas planilhas reais, anúncio sem variação traz o mesmo valor no SKU
principal e no SKU do item.
