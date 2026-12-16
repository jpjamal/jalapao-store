"""Pedido do marketplace: situação e a conferência com a venda (spec 063)."""

from decimal import Decimal

from apps.common.domain.money import money

UNPAID, TO_SHIP, SHIPPED, DELIVERED, COMPLETED = "unpaid", "to_ship", "shipped", "delivered", "completed"
CANCELLED, RETURNED, UNKNOWN = "cancelled", "returned", "unknown"

STATUSES = [
    (UNPAID, "Aguardando pagamento"), (TO_SHIP, "A enviar"), (SHIPPED, "Enviado"), (DELIVERED, "Entregue"),
    (COMPLETED, "Concluído"), (CANCELLED, "Cancelado"), (RETURNED, "Devolvido"), (UNKNOWN, "Não reconhecida"),
]
# vira venda
SELLABLE = {TO_SHIP, SHIPPED, DELIVERED, COMPLETED}
# o pedido só anda para a frente; cancelado e devolvido são o fim
_ORDER = [UNKNOWN, UNPAID, TO_SHIP, SHIPPED, DELIVERED, COMPLETED, RETURNED, CANCELLED]

RECHARGE_PERCENT = Decimal("3")
RECHARGE_SLACK = Decimal("0.50")
CENT = Decimal("0.01")


def is_older(incoming: str, current: str) -> bool:
    """A planilha traz uma situação anterior à que já se conhece: é um arquivo mais antigo."""
    return _ORDER.index(incoming) < _ORDER.index(current)


def recharge_base(gross: Decimal) -> Decimal:
    return money(gross * RECHARGE_PERCENT / 100)


def looks_like_ads_recharge(missing: Decimal, gross: Decimal) -> bool:
    """O que falta no líquido tem a cara da recarga automática de Ads: de 3% do preço até 3% + R$ 0,50."""
    base = recharge_base(gross)
    return base > 0 and base - CENT <= missing <= base + RECHARGE_SLACK


def withheld_for(gross: Decimal, percent: Decimal) -> Decimal:
    """Recarga automática de Ads de um pedido novo, pelo percentual que o dono informou."""
    return money(gross * percent / 100)
