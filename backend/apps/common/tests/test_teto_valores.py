"""Spec 043 — Caixa sem data futura e teto de R$ 1.000.000,00 nos valores em dinheiro."""

import uuid
from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.catalog.models import Product, printing_category
from apps.finance.models import CashCategory
from apps.inventory.services import adjust_stock
from apps.sales.services import create_sale
from apps.supplies.models import Supply, SupplyCategory

LIMITE = "1000000.00"
ACIMA = "1000000.01"
MENSAGEM = "Valor acima do limite de R$ 1.000.000,00. Confira se não sobrou um zero."


class TetoBase(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_superuser("teto-043")
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.today = timezone.localdate()
        self.out_category = CashCategory.objects.create(name="Despesa teste 043", direction="out")
        self.product = Product.objects.create(name="Produto teto")
        adjust_stock(product_id=self.product.id, delta=5, reason="Inicial", actor=self.user, unit_cost=Decimal("1"))
        packaging = SupplyCategory.objects.get(name="Embalagens")
        self.box = Supply.objects.create(category=packaging, name="Caixa teto")
        self.filaments, _ = SupplyCategory.objects.get_or_create(name="Filamentos", defaults={"is_filament": True})

    def cash(self, **extra):
        body = {
            "direction": "out", "amount": "10.00", "description": "Teste", "occurred_on": str(self.today),
            "category": str(self.out_category.id), **extra,
        }
        return self.client.post("/api/v1/cash/", body, format="json")


class CaixaSemDataFuturaTests(TetoBase):
    def test_043_C1_data_futura_recusada(self):
        response = self.cash(occurred_on=str(self.today + timedelta(days=1)))
        self.assertEqual(response.status_code, 400)
        self.assertIn("O lançamento não pode ter data futura.", str(response.json()))

    def test_043_C1_hoje_e_passado_aceitos(self):
        self.assertEqual(self.cash().status_code, 201)
        self.assertEqual(self.cash(occurred_on=str(self.today - timedelta(days=90))).status_code, 201)


class TetoDeValorTests(TetoBase):
    """043-C2: cada campo de dinheiro recusa R$ 1.000.000,01 e aceita R$ 1.000.000,00."""

    def routes(self):
        printing = {"weight_g": "10", "power_w": "200", "hours": 1, "minutes": 0, "energy_price_kwh": "1.56",
                    "labor_cost": "0", "fixed_cost": "0", "markup_percent": "100", "filament_price_kg": "115"}
        filament = {"category": str(self.filaments.id), "material": "PLA", "color": "Azul", "roll_weight_g": "1000"}
        return [
            ("caixa: valor", lambda v: self.cash(amount=v)),
            ("produto: preço de venda", lambda v: self.client.post(
                "/api/v1/products/", {"name": f"P {uuid.uuid4().hex[:6]}", "sale_price": v}, format="json")),
            ("produto: custo", lambda v: self.client.post(
                "/api/v1/products/", {"name": f"P {uuid.uuid4().hex[:6]}", "cost_price": v}, format="json")),
            ("peça 3D: mão de obra", lambda v: self.client.post(
                "/api/v1/products/", {"name": f"P {uuid.uuid4().hex[:6]}", "category": str(printing_category().id),
                                      "printing": {**printing, "labor_cost": v}}, format="json")),
            ("peça 3D: custo fixo", lambda v: self.client.post(
                "/api/v1/products/", {"name": f"P {uuid.uuid4().hex[:6]}", "category": str(printing_category().id),
                                      "printing": {**printing, "fixed_cost": v}}, format="json")),
            ("peça 3D: preço do kg", lambda v: self.client.post(
                "/api/v1/products/", {"name": f"P {uuid.uuid4().hex[:6]}", "category": str(printing_category().id),
                                      "printing": {**printing, "filament_price_kg": v}}, format="json")),
            ("entrada de produto: custo", lambda v: self.client.post("/api/v1/receipts/", {
                "idempotency_key": str(uuid.uuid4()), "product_id": str(self.product.id), "kind": "purchase",
                "quantity": 1, "unit_cost": v, "occurred_on": str(self.today)}, format="json")),
            ("ajuste de estoque: custo", lambda v: self.client.post("/api/v1/movements/", {
                "product": str(self.product.id), "delta": 1, "reason": "Contagem de inventário", "unit_cost": v},
                format="json")),
            ("insumo: preço do rolo", lambda v: self.client.post("/api/v1/supplies/", {
                **filament, "name": f"PLA {uuid.uuid4().hex[:6]}", "roll_price": v}, format="json")),
            ("compra de insumo: custo", lambda v: self.client.post("/api/v1/supply-receipts/", {
                "idempotency_key": str(uuid.uuid4()), "supply_id": str(self.box.id), "quantity": 1,
                "unit_cost": v, "occurred_on": str(self.today)}, format="json")),
            ("ajuste de insumo: custo", lambda v: self.client.post("/api/v1/supply-movements/", {
                "supply": str(self.box.id), "delta": 1, "reason": "Contagem", "unit_cost": v}, format="json")),
            ("venda: preço", lambda v: self.sale(unit_price=v)),
            ("venda: desconto", lambda v: self.sale(unit_price=LIMITE, discount=v)),
            ("venda: taxa", lambda v: self.sale(unit_price=LIMITE, platform_fee=v)),
            ("venda: frete", lambda v: self.sale(unit_price=LIMITE, shipping_cost=v)),
        ]

    def sale(self, unit_price, **extra):
        return self.client.post("/api/v1/sales/", {
            "idempotency_key": str(uuid.uuid4()), "channel": "direct",
            "items": [{"product_id": str(self.product.id), "quantity": 1, "unit_price": unit_price}], **extra,
        }, format="json")

    def test_043_C2_acima_do_teto_recusado(self):
        for name, post in self.routes():
            with self.subTest(name):
                response = post(ACIMA)
                self.assertEqual(response.status_code, 400, response.content)
                self.assertIn(MENSAGEM, response.content.decode())

    def test_043_C2_no_teto_aceito(self):
        for name, post in self.routes():
            with self.subTest(name):
                response = post(LIMITE)
                self.assertIn(response.status_code, (200, 201), response.content)


class TetoNaCorrecaoDeVendaTests(TetoBase):
    def test_043_C3_correcao_de_venda_respeita_o_teto(self):
        sale = create_sale(
            data={"idempotency_key": uuid.uuid4(), "channel": "direct",
                  "items": [{"product_id": self.product.id, "quantity": 1, "unit_price": Decimal("10")}]},
            actor=self.user,
        )
        item = sale.items.get()
        for field in ("unit_price", "discount", "platform_fee", "shipping_cost"):
            with self.subTest(field):
                sale.refresh_from_db()
                body = {"request_key": str(uuid.uuid4()), "expected_updated_at": sale.updated_at.isoformat(),
                        "items": [{"id": str(item.id), "unit_price": "10.00"}]}
                if field == "unit_price":
                    body["items"][0]["unit_price"] = ACIMA
                else:
                    body[field] = ACIMA
                response = self.client.patch(f"/api/v1/sales/{sale.id}/", body, format="json")
                self.assertEqual(response.status_code, 400, response.content)
                self.assertIn(MENSAGEM, response.content.decode())
        # produto novo na correção (spec 042) também tem teto
        sale.refresh_from_db()
        body = {"request_key": str(uuid.uuid4()), "expected_updated_at": sale.updated_at.isoformat(),
                "items": [{"product_id": str(Product.objects.create(name="Outro").id), "quantity": 1,
                           "unit_price": ACIMA}]}
        self.assertEqual(self.client.patch(f"/api/v1/sales/{sale.id}/", body, format="json").status_code, 400)
