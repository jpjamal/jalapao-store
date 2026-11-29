# Plano

**Filtros recolhíveis**
- `shared/components/list-toolbar.tsx`: `ListToolbar` ganha `filters?: ReactNode` e `activeCount?: number`. A
  busca fica sempre visível; `filters` fica num bloco com `id` que, abaixo de `md`, só aparece quando o botão
  "Filtros (n)" está aberto (`hidden md:flex` + estado). No `md` para cima, igual a hoje.
- `activeCount` sai do `useListQuery`/`useClientList` (contar filtros diferentes do inicial, sem a busca).
- Aplicar nas telas que usam `ListToolbar`.

**Colunas essenciais e secundárias**
- CSS em `app/globals.css`: classe `col-secondary` em `th` e `td`, escondida entre `768px` e `1279px`
  (`@media (min-width:768px) and (max-width:1279px) { .data-table .col-secondary { display:none } }`). Abaixo de
  768 px (cartões) elas continuam visíveis no cartão.
- Marcar as colunas secundárias em `products-page.tsx` (Categoria, Custo de referência, Custo médio) e revisar
  `sales-page.tsx`, `cash-page.tsx`, `receipts-page.tsx`, `supplies-page.tsx`, `listings-page.tsx`. Conferir que a
  `DetailDialog` de cada uma mostra o que foi escondido.

**Estoque**
- `features/inventory/stock-page.tsx`: o formulário fica atrás do botão "Ajustar inventário" (mesmo padrão de
  "Nova venda" em `sales-page.tsx`).
- Histórico: a API `movements` já é paginada (DRF `PageNumberPagination`, 100 por página). Aceitar `page_size` no
  `MovementViewSet` (paginação própria com `page_size_query_param` e teto de 100), pedir 20 na tela e usar o
  componente `shared/components/pagination.tsx`.

**Verificação**
- Reaproveitar o script de medição da auditoria (iframes em 375/768/1024/1366 px procurando rolagem lateral e
  elementos fora da tela) e colar o resultado no `validation.md`.
