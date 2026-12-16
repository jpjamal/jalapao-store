# 062 — Plano

- `SupplyCategory.used_until_empty` e `SupplyMovement.finished`; migração `0011_usar_ate_acabar` cria as colunas e liga a
  opção em "Material de consumo".
- `finish_supply_unit` (serviço): trava o insumo, confere categoria e saldo esperado e usa `adjust_supply_stock`.
- `POST /supply-movements/finish/` `{supply, expected_quantity}`; permissão `supplies.add_supplymovement`.
- `domain/duration.py`: regra pura da média. A lista traz os movimentos num prefetch só.
- Insumo na API ganha `used_until_empty`, `needs_purchase` e `average_duration_days`.
- Tela: `FinishSupplyDialog`, selo `buy`, opção na categoria; rota liberada no BFF.

## Ameaças

- Clique repetido ou duas telas: `expected_quantity` conferido com a linha travada (062-C3).
- Contar a despesa duas vezes: "Acabou" não cria lançamento de caixa (062-C2).
