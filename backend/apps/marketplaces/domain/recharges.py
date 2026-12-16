"""Extrato do crédito de Ads (spec 063): período coberto, recarga × lançamento do Caixa e a recarga de um pedido."""

from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal

from apps.common.domain.money import CENTAVO

DAY = timedelta(days=1)
# o dono lança a recarga no Caixa no dia dela ou pouco depois
NEAR = 3
# a Shopee tira a recarga automática depois de o pedido ser concluído
AFTER = 3


def covered_until(periods, start: date) -> date | None:
    """Último dia coberto sem buraco a partir de `start`. `periods`: (primeiro, último) de cada extrato."""
    day = start - DAY
    for first, last in sorted(periods):
        if first > day + DAY:
            break
        day = max(day, last)
    return day if day >= start else None


def pair(recharges, entries) -> dict:
    """Liga cada recarga a um lançamento de mesmo valor, até `NEAR` dias de distância, um para um. Escolhe o conjunto
    que liga mais recargas e, entre esses, o de datas mais próximas: ligar uma por vez deixaria recarga sobrando e o
    dono lançaria em dobro. As duas listas são de (chave, dia, valor)."""
    paid, cash = defaultdict(list), defaultdict(list)
    for groups, rows in ((paid, recharges), (cash, entries)):
        for key, day, amount in sorted(rows, key=lambda row: row[1]):
            groups[amount].append((key, day))
    found = {}
    for amount, rows in paid.items():
        found.update(_pair_same_amount(rows, cash[amount]))
    return found


def _pair_same_amount(rows, entries) -> dict:
    """Programação dinâmica sobre as duas listas em ordem de data: `best[i][j]` é (ligadas, −dias de distância) do que
    dá para fazer com `rows[i:]` e `entries[j:]`."""
    best = [[(0, 0)] * (len(entries) + 1) for _ in range(len(rows) + 1)]

    def linked(i, j):
        distance = abs((rows[i][1] - entries[j][1]).days)
        count, cost = best[i + 1][j + 1]
        return (count + 1, cost - distance) if distance <= NEAR else (-1, 0)

    for i in reversed(range(len(rows))):
        for j in reversed(range(len(entries))):
            best[i][j] = max(linked(i, j), best[i + 1][j], best[i][j + 1])
    found, i, j = {}, 0, 0
    while i < len(rows) and j < len(entries):
        if best[i][j] == linked(i, j):
            found[rows[i][0]] = entries[j][0]
            i, j = i + 1, j + 1
        elif best[i][j] == best[i + 1][j]:
            i += 1
        else:
            j += 1
    return found


def explained(automatic, periods, completed_on: date | None, expected: Decimal) -> bool | None:
    """O extrato mostra a recarga automática deste pedido? `automatic`: (dia, valor), e uma recarga pode juntar vários
    pedidos. `None`: o extrato ainda não cobre esses dias."""
    if completed_on is None:
        return False if periods else None
    last = completed_on + AFTER * DAY
    if any(completed_on <= day <= last and amount >= expected - CENTAVO for day, amount in automatic):
        return True
    until = covered_until(periods, completed_on)
    return False if until and until >= last else None
