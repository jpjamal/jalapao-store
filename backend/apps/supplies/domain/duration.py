"""Quanto dura um insumo usado até acabar (spec 062). Regra pura, sem banco."""


def average_days(movements):
    """Média de dias por unidade que acabou, ou `None` se nenhuma acabou.

    `movements` vem em ordem de tempo: (dia do registro, dia da compra ou None, delta, saldo depois, acabou).
    Uma unidade por vez: começa quando a anterior acaba ou quando o saldo sai de zero, e termina em "Acabou"."""
    durations = []
    start = last_end = None
    for day, purchased_on, delta, balance_after, finished in movements:
        if finished:
            if start is not None:
                durations.append(max(0, (day - start).days))
            last_end = day
            start = day if balance_after else None
        elif balance_after == 0:
            start = None
        elif delta == balance_after:
            # saiu de zero: vale o dia da compra, que pode ter sido lançada depois, mas nunca antes do último fim
            start = purchased_on or day
            if last_end and start < last_end:
                start = last_end
    if not durations:
        return None
    # meio dia arredonda para cima; acabou no mesmo dia conta como 1
    return max(1, (2 * sum(durations) + len(durations)) // (2 * len(durations)))
