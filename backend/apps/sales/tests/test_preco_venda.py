"""Spec 059 — preço da última venda por produto e canal, e preço zero recusado no registro e na correção."""

import uuid
from datetime import date
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.catalog.models import Product
from apps.inventory.services import adjust_stock
from apps.sales.models import Sale
from apps.sales.services import cancel_sale, create_sale, delete_sale


class Base(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_superuser("preco-059")
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.fone = Product.objects.create(name="Fone")
        self.caneca = Product.objects.create(name="Caneca")
        for p in (self.fone, self.caneca):
            adjust_stock(product_id=p.id, delta=50, reason="Inicial", actor=self.user, unit_cost=Decimal("10.00"))

    def vender(self, produto, preco, canal="shopee", dia=date(2026, 12, 1)):
        return create_sale(data={
            "idempotency_key": uuid.uuid4(), "channel": canal, "sold_on": dia, "reference": uuid.uuid4().hex,
            "items": [{"product_id": produto.id, "quantity": 1, "unit_price": Decimal(preco)}],
        }, actor=self.user)

    def ultimos(self):
        r = self.client.get("/api/v1/sales/last-prices/")
        self.assertEqual(r.status_code, 200, r.content)
        return {row["product_id"]: row for row in r.json()["results"]}


class UltimoPrecoTests(Base):
    def test_059_C1_ultimo_por_canal_e_geral(self):
        self.vender(self.fone, "95.00", "shopee", date(2026, 12, 1))
        self.vender(self.fone, "100.31", "shopee", date(2026, 12, 9))
        self.vender(self.fone, "90.00", "direct", date(2026, 12, 2))
        fone = self.ultimos()[str(self.fone.id)]
        self.assertEqual(fone["last"], {"unit_price": "100.31", "sold_on": "2026-12-09", "channel": "shopee"})
        self.assertEqual(fone["by_channel"]["shopee"]["unit_price"], "100.31")
        self.assertEqual(fone["by_channel"]["direct"],
                         {"unit_price": "90.00", "sold_on": "2026-12-02", "channel": "direct"})
        self.assertNotIn("site", fone["by_channel"])
        self.assertNotIn(str(self.caneca.id), self.ultimos())  # nunca vendida: fica de fora

    def test_059_C2_cancelada_e_excluida_nao_contam(self):
        self.vender(self.fone, "80.00", "shopee", date(2026, 12, 1))
        cancelada = self.vender(self.fone, "200.00", "shopee", date(2026, 12, 5))
        cancel_sale(sale_id=cancelada.id, actor=self.user)
        excluida = self.vender(self.fone, "300.00", "shopee", date(2026, 12, 6))
        delete_sale(sale_id=excluida.id, actor=self.user)
        self.assertEqual(self.ultimos()[str(self.fone.id)]["last"]["unit_price"], "80.00")

    def test_059_C2_empate_de_data_vale_a_registrada_por_ultimo(self):
        self.vender(self.fone, "70.00", "shopee", date(2026, 12, 3))
        self.vender(self.fone, "75.00", "shopee", date(2026, 12, 3))
        self.assertEqual(self.ultimos()[str(self.fone.id)]["last"]["unit_price"], "75.00")

    def test_059_preco_zero_nao_vira_sugestao(self):
        self.vender(self.fone, "100.00", "shopee", date(2026, 12, 1))
        self.vender(self.fone, "0.00", "shopee", date(2026, 12, 4))  # como a importada ou a antiga
        self.assertEqual(self.ultimos()[str(self.fone.id)]["last"]["unit_price"], "100.00")

    def test_sem_login_nao_ve(self):
        self.assertIn(APIClient().get("/api/v1/sales/last-prices/").status_code, (401, 403))


class PrecoZeroTests(Base):
    def corpo(self, preco):
        return {"idempotency_key": str(uuid.uuid4()), "channel": "shopee", "reference": uuid.uuid4().hex,
                "items": [{"product_id": str(self.fone.id), "quantity": 1, "unit_price": preco}]}

    def test_059_C5_registro_recusa_preco_zero(self):
        antes = Sale.objects.count()
        r = self.client.post("/api/v1/sales/", self.corpo("0.00"), format="json")
        self.assertEqual(r.status_code, 400, r.content)
        # a tela achata em `items.0.unit_price` e mostra no campo
        self.assertIn("maior que zero", r.json()["errors"]["items"]["0"]["unit_price"][0])
        self.assertEqual(Sale.objects.count(), antes)
        self.assertEqual(self.client.post("/api/v1/sales/", self.corpo("0.01"), format="json").status_code, 201)

    def test_059_C5_correcao_recusa_preco_zero(self):
        venda = self.vender(self.fone, "50.00")
        item = venda.items.get()
        corpo = {"request_key": str(uuid.uuid4()), "expected_updated_at": venda.updated_at.isoformat(),
                 "items": [{"id": str(item.id), "unit_price": "0.00"}]}
        r = self.client.patch(f"/api/v1/sales/{venda.id}/", corpo, format="json")
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn("maior que zero", r.content.decode())
        item.refresh_from_db()
        self.assertEqual(item.unit_price, Decimal("50.00"))

    def corrigir(self, venda, itens):
        venda.refresh_from_db()
        return self.client.patch(f"/api/v1/sales/{venda.id}/", {
            "request_key": str(uuid.uuid4()), "expected_updated_at": venda.updated_at.isoformat(), "items": itens,
        }, format="json")

    def test_059_C5_item_novo_a_zero_na_correcao_e_recusado(self):
        venda = self.vender(self.fone, "50.00")
        item = venda.items.get()
        r = self.corrigir(venda, [{"id": str(item.id), "unit_price": "50.00"},
                                  {"product_id": str(self.caneca.id), "quantity": 1, "unit_price": "0.00"}])
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn("maior que zero", r.content.decode())
        self.assertEqual(venda.items.count(), 1)

    def test_059_venda_antiga_a_zero_ainda_pode_ser_corrigida(self):
        antiga = self.vender(self.fone, "0.00", "mercado_livre")
        item = antiga.items.get()
        r = self.corrigir(antiga, [{"id": str(item.id), "unit_price": "0.00"}])
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(self.corrigir(antiga, [{"id": str(item.id), "unit_price": "80.00"}]).status_code, 200)

    def test_059_C5_previa_e_importacao_seguem_aceitando_zero(self):
        previa = self.client.post("/api/v1/sales/preview/", {**self.corpo("0.00")}, format="json")
        self.assertEqual(previa.status_code, 200, previa.content)
        self.assertEqual([w["code"] for w in previa.json()["warnings"]], ["preco_zero"])
        # a importação do Mercado Livre chama create_sale direto, com o preço do pedido
        self.assertEqual(self.vender(self.fone, "0.00", "mercado_livre").gross, Decimal("0.00"))
