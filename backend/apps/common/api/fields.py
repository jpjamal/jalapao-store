"""Campos de API reaproveitados pelos contextos."""

from rest_framework import serializers

from apps.common.domain.money import MAX_AMOUNT, MAX_AMOUNT_MESSAGE


def money_limits(**kwargs):
    """`max_value` e a mensagem do teto (spec 043), para somar a um `DecimalField` já declarado ou ao
    `extra_kwargs` de um `ModelSerializer`."""
    messages = {"max_value": MAX_AMOUNT_MESSAGE, **kwargs.pop("error_messages", {})}
    return {"max_value": MAX_AMOUNT, "error_messages": messages, **kwargs}


def MoneyField(**kwargs):  # noqa: N802 - usado como um tipo de campo, igual aos do DRF
    """Valor em reais digitado pelo dono: duas casas, não negativo e no máximo R$ 1.000.000,00 (spec 043)."""
    return serializers.DecimalField(max_digits=14, decimal_places=2, min_value=0, **money_limits(**kwargs))
