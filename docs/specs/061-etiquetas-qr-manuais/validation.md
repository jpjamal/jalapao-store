# 061 — Validação

| Critério | Prova | Resultado |
|---|---|---|
| 061-C1 | `etiquetas-qr.test.ts` + `curl` no link (200, application/pdf, 1.052.678 bytes) | ok |
| 061-C2 | teste compara o SVG com a matriz do QR; folha impressa em PDF, rasterizada a 300 dpi e lida pelo OpenCV | 15/15, 24/24 e 35/35 QR lidos, todos com o link do manual |
| 061-C3 | teste da quantidade/colunas; PDF pelo Chromium (Playwright) | 30 etiquetas com 3 por linha = 2 páginas; 24 (4/linha) e 35 (5/linha) = 1 página |
| 061-C4 | teste com `<img onerror>` no nome | escapado |
| 061-C5 | teste com `javascript:` e caminho solto | recusados |

**Checagens:** vitest 73 testes ok (19 arquivos); `tsc --noEmit` sem erro; eslint sem erro (2 avisos antigos em
`labels-page.tsx`).

**Não verificado:** a tela dentro do app logado (botão abrindo a aba e a caixa de impressão do navegador); impressão
em impressora real; leitura pela câmera de um celular.
