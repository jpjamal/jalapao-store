# 074 — Plano

## Backend

- `catalog/api/filters.py`: filtro `gtin` em `ProductFilter`, exato, com `normalize_gtin` (C1). Sem migração: o campo
  `gtin` já existe, é único e validado (spec 021).
- A última compra sai da API que já existe: `GET /receipts/?product=<id>&kind=purchase&status=confirmed&ordering=-occurred_on,-created_at&page_size=1`.
  Conferir se `ordering` aceita dois campos; se não, `-created_at` basta.
- Ligar código a produto: `PATCH /products/<id>/` com `gtin`, que já valida e recusa código repetido.
- Compra: `POST /receipts/` como hoje (C4).
- Contrato OpenAPI ganha o parâmetro `gtin`.

## Frontend

- `features/inventory/scan.ts` (regra pura, com teste): normalizar e validar o código como o backend (`normalizeGtin`,
  `gtinError`), e montar os valores iniciais da compra a partir da última compra (C2, C3).
- `features/inventory/scan-page.tsx` + rota `app/(store)/escanear`: câmera com `navigator.mediaDevices.getUserMedia`
  (traseira) e `BarcodeDetector` lendo um quadro a cada ~250 ms; para ao ler, ao desmontar e em `visibilitychange`.
  Campo para digitar sempre visível.
- Resultado: cartão do produto + formulário de compra (quantidade, custo por unidade, fornecedor, data), ou as duas
  saídas para código sem produto (`ProductPicker` filtrando sem código; link para `/produtos?novo=1&gtin=…&voltar=escanear`).
- `products-page.tsx`: ler `novo`, `gtin` e `voltar` da URL; ao salvar o produto novo, voltar para `/escanear?gtin=…`,
  que abre a compra dele.
- Menu: item "Escanear" em Loja.

## Ameaças

- Câmera: só com HTTPS e permissão do navegador; a imagem nunca sai do aparelho (a leitura é local) e nada é gravado.
- Código lido é dado de fora: passa pela mesma validação do servidor; vai para a URL só como número de 8–14 dígitos.
- Permissões: as mesmas da compra e do cadastro; o servidor continua decidindo (C7).

## Testes

- Backend: filtro `gtin` exato, com hífen/espaço, sem resultado, sem busca parcial.
- Frontend (vitest): `gtinError` com os mesmos casos do backend; valores iniciais com e sem compra anterior, ignorando
  cancelada.
- Navegador local: digitação (câmera não dá para testar no computador), 360 px e 1280 px, dois temas. Câmera conferida
  pelo dono no celular depois do deploy.
