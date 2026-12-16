# 066 — Plano

- `finance/services.py`: `cash_balance()` faz a conta uma vez; a Visão geral passa a usar a mesma função.
- `GET /cash/balance/`, com as permissões do Caixa, e a rota liberada no BFF.
- Tela: três cartões no topo de `cash-page.tsx`, recarregados junto com a lista.
- Sem migração.
