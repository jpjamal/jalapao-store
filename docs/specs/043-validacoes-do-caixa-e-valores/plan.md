# Plano

**Backend**
- `common/domain/money.py`: `MAX_AMOUNT = Decimal("1000000.00")` e a mensagem do teto.
- `common/api/fields.py` (novo): `MoneyField(**kw)`, um `DecimalField(max_digits=14, decimal_places=2, min_value=0,
  max_value=MAX_AMOUNT)` com a mensagem em português no `error_messages["max_value"]`.
- Trocar os `DecimalField` de dinheiro de entrada por `MoneyField` em: `finance/api/serializers.py` (amount),
  `catalog/api/serializers.py` (sale_price, cost_price e custos do perfil 3D que são dinheiro),
  `inventory/api/serializers.py` (unit_cost), `supplies/api/serializers.py` (preço do rolo, custo, compra),
  `sales/api/serializers.py` (`ItemInput.unit_price`, `ItemPriceInput.unit_price`, discount, platform_fee,
  shipping_cost em `SaleInput` e `SaleEditInput`). Não mexer em campos que são porcentagem, gramas ou horas.
- `CashEntrySerializer.validate_occurred_on`: recusa data maior que `timezone.localdate()`.
- Sem migração: o teto é regra de entrada, não do banco.
- `docs/openapi.yml` regerado (o `maximum` aparece nos campos).

**Frontend**
- `shared/lib/money.ts` (ou `format.ts`): `MAX_AMOUNT = 1000000`.
- Nos campos de dinheiro das telas acima, `max={MAX_AMOUNT}` e, no Caixa, `max={hoje}` no campo de data.

**Ameaças**
- Nenhuma nova: só fecha entrada de dado errado. A API continua sendo a regra; o `max` da tela é ajuda.
