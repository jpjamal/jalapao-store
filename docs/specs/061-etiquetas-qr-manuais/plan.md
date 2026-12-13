# 061 — Plano

- `frontend/src/features/tools/lib/etiquetas-qr.ts`: lista `MANUAIS`, `qrSvg` (biblioteca `qrcode` 1.5.4, só a
  matriz de módulos; o SVG é montado aqui), `folhaHtml` (A4, grade de N colunas, altura fixa por etiqueta).
- `frontend/src/features/tools/qr-labels-page.tsx`: escolha do manual, colunas, quantidade, prévia e botão
  imprimir. Mesmo jeito do Orçamento (spec 036): `window.open` + `document.write` + `print()`.
- Rota `/ferramentas/etiquetas-qr` e card na página de Ferramentas.

## Ameaças
- Texto digitado entra no HTML da aba: escapado (`escapeHtml`), 061-C4.
- Link `javascript:` no QR: recusado (`linkValido`), 061-C5.
- Dependência nova `qrcode` (+ `@types/qrcode`): pacote conhecido, conferido no registro do npm; o `npm audit` não
  aponta nada nele (os avisos existentes são de jspdf, next, sharp, dompurify e minimatch, de antes).
