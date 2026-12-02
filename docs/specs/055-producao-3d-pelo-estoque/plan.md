# Plano

Só frontend: a API de produtos já devolve `printing` (filamentos e componentes por peça), e a baixa continua no
backend (`supplies/services.py::production_requirements`).

- `features/inventory/production.ts`: `composition(product, quantity)` e `linhaInsumo` saem de
  `receipts-page.tsx` para cá; `productionLink(productId, quantity)` monta
  `/entradas?nova=1&origem=producao&produto=<id>&quantidade=<n>`; `productionHint(product, delta)` decide se o
  aviso aparece. Teste em `production.test.ts`.
- `receipts-page.tsx`: importa `composition`/`linhaInsumo`; a quantidade inicial lê `quantidade` do link.
- `stock-page.tsx`: o aviso (tom `warning` dos selos da spec 052, ícone, `role="status"`) abaixo da quantidade,
  com o botão-link.

## Ameaças

Nenhuma nova: só leitura de dado já carregado e um link interno. O link é montado com `URLSearchParams`.
