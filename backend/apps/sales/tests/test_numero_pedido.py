"""063-C18: venda de marketplace tem sempre o número do pedido, e cada número é de uma venda só."""

import uuid
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.catalog.models import Product
from apps.inventory.models import Stock
from apps.inventory.services import adjust_stock
from apps.sales.models import Sale


class OrderNumberTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_superuser("numero-063")
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.product = Product.objects.create(name="Caneca")
        adjust_stock(product_id=self.product.pk, delta=10, reason="Início", actor=self.user, unit_cost=Decimal("5"))

    def create(self, channel, reference=None):
        body = {"idempotency_key": str(uuid.uuid4()), "channel": channel,
                "items": [{"product_id": str(self.product.pk), "quantity": 1, "unit_price": "20.00"}]}
        return self.client.post("/api/v1/sales/", body if reference is None else {**body, "reference": reference},
                                format="json")

    def edit(self, sale_id, **data):
        sale = Sale.objects.get(pk=sale_id)
        return self.client.patch(f"/api/v1/sales/{sale_id}/", {
            "request_key": str(uuid.uuid4()), "expected_updated_at": sale.updated_at.isoformat(), **data,
        }, format="json")

    def test_063_C18_marketplace_sem_numero_nao_registra(self):
        for channel in ("shopee", "mercado_livre"):
            for reference in (None, "", "   "):
                response = self.create(channel, reference)
                self.assertEqual(response.status_code, 400, response.content)
                self.assertIn("número do pedido", response.json()["errors"]["reference"][0])
        self.assertEqual((Sale.objects.count(), Stock.objects.get().quantity), (0, 10))

    def test_063_C18_fora_de_marketplace_continua_opcional(self):
        for channel in ("direct", "site", "other"):
            self.assertEqual(self.create(channel).status_code, 201)

    def test_063_C18_correcao_tambem_exige_o_numero(self):
        sale = self.create("direct").json()["id"]
        self.assertIn("reference", self.edit(sale, channel="shopee").json()["errors"])
        self.assertEqual(self.edit(sale, channel="shopee", reference="PEDIDO1").status_code, 200)
        self.assertIn("reference", self.edit(sale, reference="").json()["errors"])
        self.assertEqual(Sale.objects.get().reference, "PEDIDO1")

    def test_063_C18_venda_antiga_sem_numero_pede_na_correcao(self):
        sale = self.create("direct").json()["id"]
        Sale.objects.update(channel="shopee")
        self.assertIn("reference", self.edit(sale, discount="1.00").json()["errors"])
        self.assertEqual(self.edit(sale, discount="1.00", reference="PEDIDO1").status_code, 200)

    def test_063_C18_mesmo_numero_nao_entra_em_duas_vendas(self):
        first = self.create("shopee", "PEDIDO1").json()["id"]
        response = self.create("shopee", " pedido1 ")
        self.assertEqual(response.status_code, 400)
        self.assertIn("Já existe um pedido", response.json()["errors"]["reference"][0])
        self.assertEqual((Sale.objects.count(), Stock.objects.get().quantity), (1, 9))
        other = self.create("shopee", "PEDIDO2").json()["id"]
        self.assertIn("reference", self.edit(other, reference="PEDIDO1").json()["errors"])
        # corrigir outra coisa na própria venda não esbarra nela mesma
        self.assertEqual(self.edit(first, reference="PEDIDO1", discount="1.00").status_code, 200)

    def test_063_C18_venda_cancelada_libera_o_numero(self):
        first = self.create("shopee", "PEDIDO1").json()["id"]
        self.client.post(f"/api/v1/sales/{first}/cancel/")
        self.assertEqual(self.create("shopee", "PEDIDO1").status_code, 201)
