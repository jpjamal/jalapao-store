"""Spec 054 — margem nos produtos (antes de taxas) e por quanto tempo o estoque dura."""

import uuid
from datetime import date, timedelta
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient

from apps.catalog.domain.pricing import margin
from apps.catalog.models import Product
from apps.inventory.domain.coverage import REORDER_DAYS, WINDOW_DAYS, days_left
from apps.inventory.services import adjust_stock
from apps.sales.services import cancel_sale, create_sale, delete_sale

HOJE = date(2026, 11, 29)


class RegrasTests(SimpleTestCase):
    def test_054_C1_margem_antes_de_taxas(self):
        self.assertEqual(margin(Decimal("35.00"), Decimal("18.00")), Decimal("48.6"))
        self.assertEqual(margin(Decimal("10.00"), Decimal("12.50")), Decimal("-25.0"))
        self.assertEqual(margin(Decimal("20.00"), Decimal("20.00")), Decimal("0.0"))
        self.assertIsNone(margin(Decimal("0"), Decimal("5")))

    def test_054_C2_dias_que_o_estoque_dura(self):
        self.assertEqual((WINDOW_DAYS, REORDER_DAYS), (60, 15))
        self.assertEqual(days_left(11, 14), 47)  # 11 ÷ (14/60) = 47,1 → 47, arredondado para baixo
        self.assertEqual(days_left(5, 60), 5)
        self.assertIsNone(days_left(11, 0))  # parado: sem venda na janela
        self.assertIsNone(days_left(0, 14))  # sem estoque
        self.assertIsNone(days_left(-2, 14))


class ApiTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_superuser("margem-054")
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def produto(self, nome, preco, custo, estoque=0):
        p = Product.objects.create(name=nome, sale_price=Decimal(preco), cost_price=Decimal(custo))
        if estoque:
            adjust_stock(product_id=p.id, delta=estoque, reason="Inicial", actor=self.user, unit_cost=Decimal(custo or "1"))
        return p

    def vender(self, produto, quantidade, dias_atras):
        with mock.patch("apps.sales.services.timezone.localdate", return_value=HOJE):
            return create_sale(data={
                "idempotency_key": uuid.uuid4(), "channel": "direct", "sold_on": HOJE - timedelta(days=dias_atras),
                "items": [{"product_id": produto.id, "quantity": quantidade, "unit_price": Decimal("5")}],
            }, actor=self.user)

    def listar(self, query=""):
        with mock.patch("apps.catalog.api.views.timezone.localdate", return_value=HOJE):
            body = self.client.get(f"/api/v1/products/?page_size=100{query}").json()
        return {row["name"]: row for row in body["results"]}, [row["name"] for row in body["results"]]

    def test_054_C1_margem_na_lista_e_ordenacao(self):
        self.produto("Alta 054", "35.00", "18.00")
        self.produto("Negativa 054", "10.00", "12.50")
        self.produto("Sem preço 054", "0", "5.00")
        rows, _ = self.listar()
        self.assertEqual(rows["Alta 054"]["margin"], "48.6")
        self.assertEqual(rows["Negativa 054"]["margin"], "-25.0")
        self.assertIsNone(rows["Sem preço 054"]["margin"])
        _, ordem = self.listar("&ordering=margin")
        self.assertEqual(ordem, ["Negativa 054", "Alta 054", "Sem preço 054"])  # sem preço sempre no fim
        _, ordem = self.listar("&ordering=-margin")
        self.assertEqual(ordem, ["Alta 054", "Negativa 054", "Sem preço 054"])

    def test_054_C2_vendidos_em_60_dias_e_dias_que_dura(self):
        vende = self.produto("Vende 054", "20.00", "8.00", estoque=30)
        parado = self.produto("Parado 054", "20.00", "8.00", estoque=7)
        vazio = self.produto("Vazio 054", "20.00", "8.00", estoque=3)
        self.vender(vende, 6, 1)
        self.vender(vende, 8, 59)
        self.vender(vende, 9, 61)  # fora da janela de 60 dias
        cancel_sale(sale_id=self.vender(vende, 4, 10).id, actor=self.user)
        delete_sale(sale_id=self.vender(vende, 2, 5).id, actor=self.user)
        self.vender(parado, 2, 90)  # vendeu, mas antes da janela
        self.vender(vazio, 3, 2)
        rows, _ = self.listar()
        # saldo: 30 − 6 − 8 − 9 = 7 (a cancelada e a excluída devolveram o estoque); vendeu 14 em 60 dias
        self.assertEqual((rows["Vende 054"]["quantity"], rows["Vende 054"]["sold_60d"]), (7, 14))
        self.assertEqual(rows["Vende 054"]["days_left"], 30)  # 7 ÷ (14/60) = 30
        self.assertEqual((rows["Parado 054"]["sold_60d"], rows["Parado 054"]["days_left"]), (0, None))
        self.assertEqual((rows["Vazio 054"]["quantity"], rows["Vazio 054"]["days_left"]), (0, None))
        # a janela do produto (detalhe) traz o mesmo
        with mock.patch("apps.catalog.api.views.timezone.localdate", return_value=HOJE):
            detalhe = self.client.get(f"/api/v1/products/{vende.id}/").json()
        self.assertEqual((detalhe["sold_60d"], detalhe["days_left"]), (14, 30))
