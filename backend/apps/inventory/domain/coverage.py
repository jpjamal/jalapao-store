"""Por quanto tempo o estoque dura (spec 054), no ritmo de venda recente."""

# janela do ritmo de venda: pega sazonalidade curta sem depender de um mês só
WINDOW_DAYS = 60
# abaixo disso, repor: cobre o tempo de imprimir ou comprar
REORDER_DAYS = 15


def days_left(quantity: int, sold_in_window: int) -> int | None:
    """Dias que o saldo dura: `saldo ÷ (vendidos na janela ÷ janela)`, arredondado para baixo. Sem saldo ou sem
    venda na janela (parado), não há conta: None."""
    if quantity <= 0 or sold_in_window <= 0:
        return None
    return (quantity * WINDOW_DAYS) // sold_in_window
