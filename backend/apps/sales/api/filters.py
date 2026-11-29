"""Filtros da lista de vendas (spec 027): período e recebimento."""

import django_filters

from apps.common.filters import range_filterset
from apps.sales.models import Sale


def _received(queryset, name, value):
    """`received=true`: já recebida. `received=false`: confirmada e ainda a receber."""
    if value:
        return queryset.filter(received_at__isnull=False)
    return queryset.filter(status="confirmed", received_at__isnull=True)


SaleFilter = range_filterset(
    Sale,
    # período pela data da venda (spec 042), não pela data do registro
    date_field="sold_on",
    fields=["channel", "status"],
    extra={"received": django_filters.BooleanFilter(method=_received)},
)
