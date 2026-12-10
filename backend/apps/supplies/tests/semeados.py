"""Ajuda para testes que contam insumos: tira os que a migração da spec 060 semeia (Material de consumo)."""

from apps.supplies.models import Supply, SupplyStock


def sem_insumos_semeados():
    SupplyStock.objects.filter(supply__category__name="Material de consumo").delete()
    Supply.objects.filter(category__name="Material de consumo").delete()
