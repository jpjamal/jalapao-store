"""Spec 053-C4 — vendas do produto por mês, na janela do produto: 6 meses, só vendas confirmadas e não excluídas,
pela data da venda."""

import uuid
from datetime import date
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.catalog.models import Product
from apps.inventory.services import adjust_stock
from apps.sales.services import cancel_sale, create_sale, delete_sale

HOJE = date(2026, 11, 29)


class VendasPorMesTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_superuser("vendas-mes-053")
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.produto = Product.objects.create(name="Luminária 053")
        self.outro = Product.objects.create(name="Outro 053")
        for p in (self.produto, self.outro):
            adjust_stock(product_id=p.id, delta=50, reason="Inicial", actor=self.user, unit_cost=Decimal("1"))

    def vender(self, quantity, sold_on, produto=None):
        return create_sale(data={
            "idempotency_key": uuid.uuid4(), "channel": "direct", "sold_on": sold_on,
            "items": [{"product_id": (produto or self.produto).id, "quantity": quantity, "unit_price": Decimal("5")}],
        }, actor=self.user)

    def series(self):
        with mock.patch("apps.sales.services.timezone.localdate", return_value=HOJE), \
                mock.patch("apps.catalog.api.views.timezone.localdate", return_value=HOJE):
            response = self.client.get(f"/api/v1/products/{self.produto.id}/sales-by-month/")
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()

    def test_053_C4_seis_meses_pela_data_da_venda_so_confirmadas(self):
        with mock.patch("apps.sales.services.timezone.localdate", return_value=HOJE):
            self.vender(3, date(2026, 11, 2))
            self.vender(2, date(2026, 11, 20))
            self.vender(4, date(2026, 8, 15))
            self.vender(9, date(2026, 5, 31))  # fora dos 6 meses
            self.vender(7, date(2026, 11, 5), produto=self.outro)  # outro produto
            cancelada = self.vender(5, date(2026, 10, 1))
            cancel_sale(sale_id=cancelada.id, actor=self.user)
            excluida = self.vender(6, date(2026, 9, 1))
            delete_sale(sale_id=excluida.id, actor=self.user)
        body = self.series()
        self.assertEqual([m["month"] for m in body["months"]], ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"])
        self.assertEqual([m["quantity"] for m in body["months"]], [0, 0, 4, 0, 0, 5])
        self.assertEqual([m["partial"] for m in body["months"]], [False] * 5 + [True])
        self.assertEqual(body["total"], 9)

    def test_053_C4_sem_vendas(self):
        body = self.series()
        self.assertEqual(body["total"], 0)
        self.assertEqual(len(body["months"]), 6)
