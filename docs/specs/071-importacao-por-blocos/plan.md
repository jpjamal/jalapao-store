# 071 — Plano

- Backend: `POST /sales/attach-label` com `order_id`, `zpl` e `source_name`. Procura o pedido confirmado e não excluído pelo número
  (referência, número externo ou número da etiqueta), sem diferenciar maiúsculas. Resultado: `saved`, `has_label` ou `not_found`
  (também quando há mais de um). Reaproveita a validação de ZPL que já existe.
- `GET /marketplace/imports/last`: a data do último envio de cada tipo.
- `POST /marketplace/imports` aceita `expect` (lista de tipos) e recusa outro tipo com mensagem.
- Frontend: `lerZip` (formato zip, `DecompressionStream`), `separarEtiquetas` (uma por `~DG`, ou por `^XA…^XZ` sem gráfico), OCR
  pela função que o pedido já usa, uma etiqueta por vez.

## Ameaças

- Etiqueta no pedido errado: o servidor só guarda com número de um único pedido, e a leitura que não acha pedido nunca escolhe um
  "parecido".
- Arquivo grande ou zip malicioso: limite de 5 MB por etiqueta (o mesmo de hoje), 20 MB no zip, só arquivos `.txt` dentro dele.
