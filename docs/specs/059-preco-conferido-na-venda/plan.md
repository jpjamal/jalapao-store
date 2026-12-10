# Plano

## Backend

- **`apps/sales/services.py`: `last_prices()`.** Lê os itens de vendas confirmadas e não excluídas em ordem de
  data de venda mais recente, depois de registro mais recente (`-sale__sold_on`, `-sale__created_at`,
  `-created_at`). Fica com o primeiro item de cada produto (`last`) e o primeiro de cada par produto + canal
  (`by_channel`). Cada um traz `unit_price`, `sold_on` e `channel`.
  - É uma consulta só, que busca apenas as colunas necessárias e é percorrida em Python. Isso funciona igual em
    Postgres e no SQLite dos testes. O volume da loja é de centenas de itens.
- **`GET /api/v1/sales/last-prices`** (`@action` no `SaleViewSet`): devolve
  `{ "results": [{ product_id, last: {...}, by_channel: { shopee: {...}, ... } }] }`.
  - A permissão é a mesma da lista de vendas.
  - Tem `extend_schema` com serializer de saída, porque o deploy roda `spectacular --fail-on-warn`.
  - Uma chamada só cobre todos os canais, então trocar o canal na tela não faz nova busca.
- **Bloqueio do zero (059-C5).**
  - `SaleItemInput(ItemInput)` recusa `unit_price <= 0` com "Informe o preço de venda (maior que zero)." e é usado
    só em `SaleInput` (o registro).
  - A correção checa em `_edit_items` (precisa do preço que já estava): zero só passa se o item já era zero. Item novo
    ou preço alterado para zero é recusado em `items.N.unit_price`. Ajuste depois da verificação independente: antes a
    regra ficava no `ItemEditInput` e travava qualquer correção de venda antiga com item a zero.
  - `last_prices()` ignora itens com preço zero, para não sugerir 0,00.
  - `SalePreviewInput` continua com `ItemInput`, que aceita zero só para calcular.
  - A importação do Mercado Livre chama `create_sale` direto e não passa por esses serializers, então não muda.

## Frontend

- **BFF** (`src/app/api/[...path]/route.ts`): `last-prices` entra na regex de `sales\/(?:ml-preview|ml-import|preview)`.
- **`features/sales/last-price.ts`** (novo, função pura): `sugerirPreco(productId, channel, lastPrices, product)`
  devolve `{ price, origem }` na ordem da spec. O `origem` é o texto do aviso.
  - A data sai de `diaBr`, que corta a string e não depende de fuso.
- **`sale-form.tsx`**:
  - carrega `sales/last-prices` uma vez;
  - cada item ganha `fonte: "sugerido" | "manual"` e `conferido: boolean`;
  - escolher o produto preenche pela sugestão, com `fonte: "sugerido"`; editar o preço vira `manual`;
  - mudar preço, quantidade ou produto zera `conferido`;
  - trocar o canal recalcula só os itens `sugerido` e desmarca a caixinha deles (059-C3; a mudança de preço precisa
    ser conferida de novo);
  - o `initialProduct` (atalho `?produto=`) também passa pela sugestão;
  - preço com `min="0.01"`.
- **Caixinha "Conferi o preço"** por item: `<input type="checkbox" required>` com rótulo, `data-field` e
  `data-missing="Confira o preço deste item."` (o `form-errors` passou a usar `data-missing` como mensagem de
  obrigatório). A checagem local do envio põe o foco e a mensagem no item (059-C4).
  - Se a lista de últimos preços falhar ao carregar, o aviso diz "Não foi possível buscar a última venda: confira o
    preço" e a sugestão cai no cadastro.
- **`edit-sale-dialog.tsx`**: preço com `min="0.01"` e produto novo sem preço no cadastro vem vazio. O diálogo não usa
  os erros por campo (spec 046): o navegador barra o zero com o balão dele, e erro da API vai para o bloco do topo.
- **`shared/ui/input.tsx`**: `aria-describedby` da tela e o do erro passam a ser juntados (antes um apagava o outro).

## Ameaças

- Nenhum dado novo é exposto. `last-prices` devolve preços de venda que a lista de vendas já mostra a quem tem a
  mesma permissão.
- O bloqueio do zero é feito no servidor, então não depende só da tela (CTL: teste de API 059-C5).
