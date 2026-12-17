"""Produto kit (spec 069): não tem estoque próprio. Vender um kit tira as peças, cada uma ao seu custo médio, e quantos kits
há é quantos dá para montar com a peça mais escassa."""

from collections import defaultdict
from decimal import Decimal

from django.db.models import Case, F, IntegerField, OuterRef, Subquery, Value, When
from django.db.models.functions import Coalesce

from apps.common.domain.money import money


def parts_map(kit_ids) -> dict:
    """Kit → [(peça, quantidade por kit)], sempre na mesma ordem (pela peça), que é a ordem das baixas."""
    from apps.catalog.models import KitPart

    result = defaultdict(list)
    rows = KitPart.objects.filter(kit_id__in=list(kit_ids)).order_by("part_id").values_list("kit_id", "part_id", "quantity")
    for kit_id, part_id, quantity in rows:
        result[kit_id].append((part_id, quantity))
    return result


def stock_needs(rows, kits) -> dict:
    """O que sai do estoque para `rows` [(produto, unidades)]: o próprio produto ou, no kit, as peças."""
    needs = defaultdict(int)
    for product, units in rows:
        if product.is_kit:
            for part_id, quantity in kits.get(product.pk, []):
                needs[part_id] += quantity * units
        else:
            needs[product.pk] += units
    return needs


def available_expression():
    """Quantidade para a lista de produtos: o estoque, ou no kit quantos dá para montar (peça inativa conta zero)."""
    from apps.catalog.models import KitPart

    can = (
        KitPart.objects.filter(kit=OuterRef("pk"))
        .annotate(can=Case(
            When(part__active=False, then=Value(0)),
            default=Coalesce(F("part__stock__quantity"), Value(0)) / F("quantity"),
            output_field=IntegerField(),
        ))
        .order_by("can")
        .values("can")[:1]
    )
    return Case(
        When(is_kit=True, then=Coalesce(Subquery(can, output_field=IntegerField()), Value(0))),
        default=Coalesce(F("stock__quantity"), Value(0)),
        output_field=IntegerField(),
    )


def _stock(product):
    return getattr(product, "stock", None)


def kit_available(kit) -> int:
    parts = list(kit.kit_parts.all())
    if not parts:
        return 0
    return min(
        0 if not line.part.active else ((_stock(line.part).quantity if _stock(line.part) else 0) // line.quantity)
        for line in parts
    )


def part_cost(product) -> Decimal:
    """Custo de uma unidade da peça: o médio do estoque ou, sem estoque, o do cadastro."""
    stock = _stock(product)
    return stock.average_cost if stock and stock.quantity else product.cost_price


def kit_cost(kit) -> Decimal:
    return money(sum((part_cost(line.part) * line.quantity for line in kit.kit_parts.all()), Decimal(0)))
