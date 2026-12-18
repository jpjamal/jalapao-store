# 075 e 076 — Plano

## Backend

- `inventory/models.py`: `SerialUnit` (produto, número, origem `manufacturer|generated`, situação
  `available|sold|returned|void`, entrada de produção); `SaleSerial` (pedido, produto, unidade, `removed_at` ao desfazer,
  `returned_at` na devolução: a ligação nunca é apagada); `SerialEvent` (unidade, tipo `entry|sale|unlinked|return|void`,
  data, pedido, entrada, quem, observação), só acrescentado, ordem pelo `id`. Único: produto + número.
- `sales/models.py`: `SaleItem.serials_skipped` (quantos "sem número").
- `inventory/domain/serials.py` (puro): `normalize_serial`, `serial_error`, `next_serials(sku, last, n)`.
- `inventory/serials.py` (casos de uso, transação e trava): `record_sale_serial`, `unlink_sale_serial`, `skip`,
  `unskip`, `register_return`, `generate_for_receipt`, `void_for_receipt`.
- API: `/sales/<id>/serials/` (POST ler), `/sales/<id>/serials/<unidade>/unlink/` (POST), `/sales/<id>/serials/skip/`
  e `/unskip/`; `/serials/` (lista e busca, filtro `status`), `/serials/<id>/`, `/serials/<id>/return/` (POST).
  `ReceiptInput.generate_serials`; `ReceiptSerializer.serials`. `SaleSerializer`: `serials` e `serials_skipped` por item,
  com prefetch.
- Cancelar produção chama `void_for_receipt`. Corrigir o pedido chama `check_item_quantity` ao diminuir ou tirar
  produto (075-C12).
- BFF: as rotas novas entram na lista de caminhos permitidos de `app/api/[...path]/route.ts`.

## Frontend

- `shared/components/barcode-camera.tsx`: câmera tirada da tela Escanear, com os formatos por parâmetro e um filtro
  (ignorar o GTIN do produto).
- `features/sales/components/sale-serials.tsx`: seção da janela do pedido.
- `features/inventory/serials-page.tsx` + `/numeros-de-serie`: busca, histórico, conferir devolução, reimprimir etiqueta.
- `features/tools/lib/etiquetas-qr.ts`: `folhaSeriaisHtml` (um QR por número).
- `receipts-page.tsx`: opção de gerar e abrir a folha depois de registrar.

## Ameaças

- Número de série é dado de fora: normalizado e validado no servidor; vai na URL só codificado.
- Corrida: dois toques ou dois aparelhos lendo o mesmo número; trava na unidade (select_for_update) e restrição única.
- Histórico só acrescenta: nenhuma rota apaga evento.
- Dados pessoais: o número de série não identifica pessoa; o histórico mostra o pedido pela referência, como hoje.
