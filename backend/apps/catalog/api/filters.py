"""Filtros das listagens do catálogo (spec 027)."""

import django_filters

from apps.catalog.domain.gtin import normalize_gtin
from apps.catalog.kits import available_expression
from apps.catalog.models import Product


class ProductFilter(django_filters.FilterSet):
    # `in_stock=true`: com saldo; `in_stock=false`: sem saldo (inclusive produto que nunca teve estoque)
    in_stock = django_filters.BooleanFilter(method="filter_in_stock")
    # `gtin=<código>`: só o produto com esse código exato, para a tela Escanear (spec 074); a busca parcial é `search`
    gtin = django_filters.CharFilter(method="filter_gtin")

    class Meta:
        model = Product
        fields = ["category", "active"]

    def filter_gtin(self, queryset, name, value):
        # UPC-A (12 dígitos) e o mesmo código como EAN-13 (com 0 na frente) são o mesmo produto
        code = normalize_gtin(value)
        same = {code}
        if len(code) == 12:
            same.add(f"0{code}")
        elif len(code) == 13 and code.startswith("0"):
            same.add(code[1:])
        return queryset.filter(gtin__in=same)

    def filter_in_stock(self, queryset, name, value):
        # kit (spec 069): conta quantos dá para montar
        queryset = queryset.alias(can_sell=available_expression())
        if value:
            return queryset.filter(can_sell__gt=0)
        return queryset.exclude(can_sell__gt=0)
