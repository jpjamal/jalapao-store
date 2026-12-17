"""Filtros das listagens do catálogo (spec 027)."""

import django_filters

from apps.catalog.kits import available_expression
from apps.catalog.models import Product


class ProductFilter(django_filters.FilterSet):
    # `in_stock=true`: com saldo; `in_stock=false`: sem saldo (inclusive produto que nunca teve estoque)
    in_stock = django_filters.BooleanFilter(method="filter_in_stock")

    class Meta:
        model = Product
        fields = ["category", "active"]

    def filter_in_stock(self, queryset, name, value):
        # kit (spec 069): conta quantos dá para montar
        queryset = queryset.alias(can_sell=available_expression())
        if value:
            return queryset.filter(can_sell__gt=0)
        return queryset.exclude(can_sell__gt=0)
