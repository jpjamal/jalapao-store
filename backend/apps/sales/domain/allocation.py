"""Lucro da venda dividido entre os itens (spec 056).

O lucro gravado na venda já tira, além do custo de cada item, os custos que são da venda inteira: desconto, taxa
do marketplace, frete e insumos (embalagem). Esses custos da venda são a diferença entre a soma dos lucros dos itens
e o lucro da venda, e cada item leva a parte proporcional ao seu valor (preço × quantidade). Itens todos sem valor
dividem em partes iguais. Cada parte é arredondada a centavo e o último item leva o resto, para a soma fechar."""

from decimal import Decimal

from apps.common.domain.money import money


def allocate_profit(lines, sale_profit):
    """`lines`: `[(valor do item, custo do item)]`. Devolve o lucro de cada item, na mesma ordem."""
    if not lines:
        return []
    item_profits = [Decimal(value) - Decimal(cost) for value, cost in lines]
    sale_costs = sum(item_profits) - Decimal(sale_profit)
    total_value = sum(Decimal(value) for value, _ in lines)
    shares = []
    for value, _ in lines[:-1]:
        weight = Decimal(value) / total_value if total_value else Decimal(1) / len(lines)
        shares.append(money(sale_costs * weight))
    shares.append(money(sale_costs - sum(shares)))
    return [money(profit - share) for profit, share in zip(item_profits, shares)]
