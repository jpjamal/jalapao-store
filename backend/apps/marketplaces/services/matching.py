"""Acha a venda cadastrada de um pedido do marketplace (spec 063): pelo número do pedido ou, sem número, pela
semelhança. A semelhança só gera pergunta para o dono, nunca vínculo."""

from datetime import timedelta

from django.db.models import Q
from django.db.models.functions import Trim, Upper
from django.utils import timezone

from apps.marketplaces.models import MarketplaceOrder
from apps.sales.models import Sale

DAYS_BEFORE, DAYS_AFTER = 1, 10


def is_live(sale) -> bool:
    return sale.status == "confirmed" and sale.deleted_at is None


def _sales():
    return Sale.objects.select_related("label").prefetch_related("items__product")


def numbers_of(sale) -> set:
    label = getattr(sale, "label", None)
    # o número digitado à mão pode ter espaço ou minúscula
    return {n.strip().upper() for n in (sale.external_id, sale.reference, label.order_id if label else "")} - {""}


def units_of(sale) -> dict:
    return {item.product_id: item.quantity for item in sale.items.all()}


def sales_by_number(order_ids) -> dict:
    """Número do pedido → venda, pelo código importado, pela referência ou pela etiqueta. Com mais de uma, vale a
    confirmada."""
    wanted, found = set(order_ids), {}
    sales = _sales().alias(
        typed=Upper(Trim("reference")), on_label=Upper(Trim("label__order_id"))
    ).filter(Q(external_id__in=wanted) | Q(typed__in=wanted) | Q(on_label__in=wanted)).order_by("created_at")
    for sale in sales:
        for number in numbers_of(sale) & wanted:
            if number not in found or (is_live(sale) and not is_live(found[number])):
                found[number] = sale
    return found


def current_sale(order, numbered):
    """A venda do pedido. Se a ligada foi cancelada aqui e o dono registrou outra com o mesmo número, vale a nova."""
    found = numbered.get(order.order_id)
    if order.sale is None or (not is_live(order.sale) and found is not None and is_live(found)):
        return found
    return order.sale


def locked_sale(sale_id):
    """Trava a venda e só então lê: uma correção feita no meio do caminho já aparece aqui."""
    Sale.objects.select_for_update().get(pk=sale_id)
    return _sales().get(pk=sale_id)


def sales_to_learn_from(channel) -> list:
    """[(pedido, venda)] dos pedidos ainda não conferidos que já têm venda confirmada com o número."""
    orders = list(
        MarketplaceOrder.objects.filter(channel=channel, checked_net__isnull=True).prefetch_related("lines")
    )
    found = sales_by_number([order.order_id for order in orders])
    return [
        (order, found[order.order_id])
        for order in orders if order.order_id in found and is_live(found[order.order_id])
    ]


def unnumbered_sales(channel) -> list:
    """Vendas confirmadas do canal que não são de nenhum pedido importado."""
    sales = list(_sales().filter(
        channel=channel, status="confirmed", deleted_at__isnull=True, marketplace_order__isnull=True, external_id=""
    ))
    known = set(MarketplaceOrder.objects.filter(
        channel=channel, order_id__in=set().union(*map(numbers_of, sales))
    ).values_list("order_id", flat=True))
    return [sale for sale in sales if not numbers_of(sale) & known]


def closeness(order, sale) -> tuple:
    """Quanto menor, mais a venda se parece com o pedido: diferença de líquido, depois de data."""
    days = abs((sale.sold_on - timezone.localdate(order.ordered_at)).days)
    return abs(order.net - sale.net - sale.ads_withheld), days, sale.sold_on, str(sale.pk)


def similar_sales(order, units, sales) -> list:
    """Vendas sem número com os mesmos produtos e quantidades, registradas perto da data do pedido; a mais parecida
    primeiro."""
    ordered_on = timezone.localdate(order.ordered_at)
    first, last = ordered_on - timedelta(days=DAYS_BEFORE), ordered_on + timedelta(days=DAYS_AFTER)
    close = [sale for sale in sales if first <= sale.sold_on <= last and units_of(sale) == units]
    return sorted(close, key=lambda sale: closeness(order, sale))
