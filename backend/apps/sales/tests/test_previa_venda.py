"""Spec 048 — prévia do líquido e do lucro antes de confirmar a venda."""

import uuid
from datetime import date
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.catalog.models import Product
from apps.finance.models import CashEntry
from apps.inventory.models import Movement, Stock
from apps.inventory.services import adjust_stock
from apps.sales.models import Sale
from apps.supplies.models import Supply, SupplyCategory, SupplyMovement, SupplyStock
from apps.supplies.services import create_supply_receipt


class PreviaBase(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_superuser("previa-048")
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.caneca = Product.objects.create(name="Caneca")
        adjust_stock(product_id=self.caneca.id, delta=4, reason="Inicial", actor=self.user, unit_cost=Decimal("12.50"))
        self.box = Supply.objects.create(category=SupplyCategory.objects.get(name="Embalagens"), name="Caixa M")
        create_supply_receipt(data=dict(idempotency_key=uuid.uuid4(), supply_id=self.box.id, quantity=5,
                                        unit_cost=Decimal("2.00"), occurred_on=date(2026, 11, 1)), actor=self.user)

    def corpo(self, preco="30.00", quantidade=2, **extra):
        return {
            "channel": "direct",
            "items": [{"product_id": str(self.caneca.id), "quantity": quantidade, "unit_price": preco}],
            "supplies": [{"supply_id": str(self.box.id), "quantity": 1}],
            "discount": "1.00", "platform_fee": "2.00", "shipping_cost": "3.00",
            **extra,
        }

    def previa(self, **corpo):
        return self.client.post("/api/v1/sales/preview/", self.corpo(**corpo), format="json")


class PreviaTests(PreviaBase):
    def test_048_C1_devolve_os_numeros_sem_gravar_nada(self):
        contagem = (Sale.objects.count(), Movement.objects.count(), CashEntry.objects.count(),
                    SupplyMovement.objects.count())
        r = self.previa()
        self.assertEqual(r.status_code, 200, r.content)
        body = r.json()
        # 60 − 1 − 2 − 3 = 54; custo 2 × 12,50 = 25; caixa 2,00; lucro 54 − 25 − 2 = 27; margem 27 ÷ 60 = 45%
        self.assertEqual(
            (body["gross"], body["net"], body["items_cost"], body["supplies_cost"], body["profit"], body["margin"]),
            ("60.00", "54.00", "25.00", "2.00", "27.00", "45.0"),
        )
        self.assertEqual(body["warnings"], [])
        self.assertEqual(contagem, (Sale.objects.count(), Movement.objects.count(), CashEntry.objects.count(),
                                    SupplyMovement.objects.count()))
        self.assertEqual(Stock.objects.get(product=self.caneca).quantity, 4)
        self.assertEqual(SupplyStock.objects.get(supply=self.box).quantity, 5)

    def test_048_C1_avisos_de_preco_zero_e_abaixo_do_custo(self):
        zero = self.previa(preco="0.00", discount="0.00", platform_fee="0.00", shipping_cost="0.00").json()
        self.assertEqual([w["code"] for w in zero["warnings"]], ["preco_zero"])
        abaixo = self.previa(preco="10.00", discount="0.00", platform_fee="0.00", shipping_cost="0.00").json()
        self.assertEqual(abaixo["warnings"], [
            {"product_id": str(self.caneca.id), "code": "abaixo_do_custo", "unit_cost": "12.50"},
        ])
        self.assertEqual(abaixo["profit"], "-7.00")  # 20 − 25 − 2

    def test_048_C2_igual_a_venda_criada_logo_depois(self):
        previa = self.previa().json()
        venda = self.client.post("/api/v1/sales/", {**self.corpo(), "idempotency_key": str(uuid.uuid4())},
                                 format="json").json()
        self.assertEqual((previa["net"], previa["items_cost"], previa["supplies_cost"], previa["profit"]),
                         (venda["net"], venda["cost_total"], venda["supplies_cost"], venda["profit"]))

    def test_048_C3_mesmos_erros_da_venda(self):
        maior = self.previa(discount="100.00")
        self.assertEqual(maior.status_code, 400)
        self.assertIn("Descontos, taxas e frete não podem superar o valor bruto.", maior.content.decode())
        sem_estoque = self.previa(quantidade=9)
        self.assertEqual(sem_estoque.status_code, 400)
        self.assertIn("Estoque insuficiente para Caneca", sem_estoque.content.decode())
        Product.objects.filter(pk=self.caneca.pk).update(active=False)
        inativo = self.previa()
        self.assertEqual(inativo.status_code, 400)
        self.assertIn("Produto inexistente ou inativo.", inativo.content.decode())

    def test_previa_exige_permissao_de_vender(self):
        user = get_user_model().objects.create_user("so-ve-048")
        client = APIClient()
        client.force_authenticate(user)
        self.assertEqual(client.post("/api/v1/sales/preview/", self.corpo(), format="json").status_code, 403)
