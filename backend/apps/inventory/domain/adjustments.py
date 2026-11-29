"""Regras do ajuste manual de estoque (spec 051)."""

# Entrada com estes motivos não é ajuste: compra e produção passam por Compras e produção, onde a compra fica a
# pagar e sai do Caixa, e a produção baixa os insumos (spec 041). O motivo é texto livre, então a comparação
# ignora maiúsculas e espaços a mais.
ADJUST_REASONS_BLOCKED = ("Compra / reposição", "Produção 3D")
BLOCKED_REASON_MESSAGE = (
    "Compra e produção se registram em Compras e produção, para entrar no caixa e baixar os insumos."
)


def _normal(text: str) -> str:
    return " ".join(text.split()).casefold()


def is_blocked_entry(delta: int, reason: str) -> bool:
    """Entrada de estoque com motivo de compra ou de produção."""
    return delta > 0 and _normal(reason) in {_normal(r) for r in ADJUST_REASONS_BLOCKED}
