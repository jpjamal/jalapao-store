"""Dinheiro: todo valor da loja é em reais, com duas casas e arredondamento comercial."""

from decimal import ROUND_HALF_UP, Decimal

CENTAVO = Decimal("0.01")


def money(value) -> Decimal:
    """Arredonda para centavos (meio para cima), como no caixa."""
    return Decimal(value).quantize(CENTAVO, rounding=ROUND_HALF_UP)


# Teto de qualquer valor em dinheiro digitado pelo dono (spec 043). Um zero a mais por engano não passa. Muda só aqui.
MAX_AMOUNT = Decimal("1000000.00")
MAX_AMOUNT_MESSAGE = "Valor acima do limite de R$ 1.000.000,00. Confira se não sobrou um zero."
