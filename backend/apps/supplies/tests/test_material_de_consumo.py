"""Spec 060 — categoria "Material de consumo": fitas e colas como despesa do mês."""

import importlib
import uuid
from datetime import date
from decimal import Decimal

from django.apps import apps as django_apps
from django.contrib.auth import get_user_model
from django.test import TestCase

from apps.finance.services import supply_expense
from apps.supplies.models import Supply, SupplyCategory, SupplyStock
from apps.supplies.services import create_supply_receipt, pay_supply_receipt

migracao = importlib.import_module("apps.supplies.migrations.0010_material_de_consumo")
ESPERADOS = {"Fita durex": "rolo", "Fita dupla face": "rolo", "Cola quente": "bastão", "Super Bonder": "tubo"}


def rodar():
    migracao.criar_material_de_consumo(django_apps, None)


class MaterialDeConsumoTests(TestCase):
    def categoria(self):
        return SupplyCategory.objects.get(name="Material de consumo")

    def test_060_C1_categoria_e_insumos(self):
        cat = self.categoria()
        self.assertTrue(cat.active)
        self.assertTrue(cat.counts_as_expense)
        self.assertFalse(cat.is_filament)
        insumos = {s.name: s for s in Supply.objects.filter(category=cat)}
        self.assertEqual({n: s.unit for n, s in insumos.items()}, ESPERADOS)
        for s in insumos.values():
            self.assertTrue(s.active)
            self.assertIsNone(s.unit_cost)
            self.assertEqual(s.stock.quantity, 0)
            self.assertIn("não use em venda", s.notes)

    def test_060_C2_compra_paga_vira_despesa(self):
        user = get_user_model().objects.create_user(username="dono060")
        fita = Supply.objects.get(name="Fita durex")
        antes = supply_expense()
        compra = create_supply_receipt(
            data=dict(idempotency_key=uuid.uuid4(), supply_id=fita.id, quantity=2, unit_cost=Decimal("6.50"),
                      occurred_on=date(2026, 12, 10)),
            actor=user,
        )
        self.assertTrue(compra.counts_as_expense_snapshot)
        pay_supply_receipt(receipt_id=compra.id, occurred_on=date(2026, 12, 10), actor=user)
        self.assertEqual(supply_expense() - antes, Decimal("13.00"))

    def test_060_C3_colas_e_fitas_vazia_fica_desativada(self):
        self.assertFalse(SupplyCategory.objects.get(name="Colas e fitas").active)

    def test_060_C3_colas_e_fitas_com_insumo_fica_intocada(self):
        antiga = SupplyCategory.objects.get(name="Colas e fitas")
        antiga.active = True
        antiga.save()
        Supply.objects.create(category=antiga, name="Cola de contato")
        rodar()
        antiga.refresh_from_db()
        self.assertTrue(antiga.active)
        self.assertFalse(antiga.counts_as_expense)

    def test_060_C4_rodar_de_novo_nao_duplica(self):
        rodar()
        rodar()
        self.assertEqual(SupplyCategory.objects.filter(name__iexact="material de consumo").count(), 1)
        self.assertEqual(Supply.objects.filter(category=self.categoria()).count(), 4)

    def test_060_C4_reaproveita_nome_com_outras_maiusculas(self):
        cat = self.categoria()
        SupplyStock.objects.filter(supply__category=cat).delete()
        Supply.objects.filter(category=cat).delete()
        cat.name = "MATERIAL DE CONSUMO"
        cat.save()
        Supply.objects.create(category=cat, name="FITA DUREX", unit="unidade")
        rodar()
        self.assertEqual(SupplyCategory.objects.filter(name__iexact="material de consumo").count(), 1)
        self.assertEqual(Supply.objects.filter(category=cat).count(), 4)
        self.assertEqual(Supply.objects.get(category=cat, name="FITA DUREX").unit, "unidade")
