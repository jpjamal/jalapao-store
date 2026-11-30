"""Spec 051, item 1 — o ajuste de estoque não é caminho para compra nem produção."""

from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.catalog.models import Product
from apps.inventory.models import Movement
from apps.inventory.services import adjust_stock

MENSAGEM = "Compra e produção se registram em Compras e produção, para entrar no caixa e baixar os insumos."


class AjusteSemCompraNemProducaoTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_superuser("ajuste-051")
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.product = Product.objects.create(name="Produto ajuste")
        adjust_stock(product_id=self.product.id, delta=5, reason="Inicial", actor=self.user, unit_cost=Decimal("2"))

    def adjust(self, delta, reason, **extra):
        body = {"product": str(self.product.id), "delta": delta, "reason": reason, **extra}
        return self.client.post("/api/v1/movements/", body, format="json")

    def test_051_C1_entrada_com_motivo_de_compra_ou_producao_e_recusada(self):
        for reason in ("Compra / reposição", "Produção 3D", "  compra / REPOSIÇÃO ", "produção  3d"):
            with self.subTest(reason):
                response = self.adjust(3, reason, unit_cost="2.00")
                self.assertEqual(response.status_code, 400, response.content)
                self.assertIn(MENSAGEM, response.content.decode())
        self.assertEqual(self.product.stock.quantity, 5)

    def test_051_C1_ajustes_de_verdade_continuam_aceitos(self):
        self.assertEqual(self.adjust(2, "Contagem de inventário", unit_cost="2.00").status_code, 201)
        self.assertEqual(self.adjust(1, "Devolução", unit_cost="2.00").status_code, 201)
        self.assertEqual(self.adjust(-1, "Perda / defeito").status_code, 201)
        self.assertEqual(self.adjust(-1, "Uso pessoal").status_code, 201)
        # saída com o motivo antigo não é entrada sem caixa: continua aceita (ex.: desfazer um lançamento antigo)
        self.assertEqual(self.adjust(-1, "Compra / reposição").status_code, 201)

    def test_051_C1_historico_antigo_continua_na_lista(self):
        # movimento antigo feito antes da regra (direto no serviço, como era pela tela)
        adjust_stock(product_id=self.product.id, delta=1, reason="Compra / reposição", actor=self.user,
                     unit_cost=Decimal("2"))
        listed = self.client.get("/api/v1/movements/").json()["results"]
        self.assertIn("Compra / reposição", [row["reason"] for row in listed])
        self.assertTrue(Movement.objects.filter(reason="Compra / reposição").exists())


class VendasDoProdutoTests(TestCase):
    """Spec 051-C5: o atalho "Ver vendas" filtra a lista de vendas pelo produto."""

    def setUp(self):
        from apps.sales.services import create_sale

        self.user = get_user_model().objects.create_superuser("vendas-051")
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.a = Product.objects.create(name="Produto A")
        self.b = Product.objects.create(name="Produto B")
        for produto in (self.a, self.b):
            adjust_stock(product_id=produto.id, delta=5, reason="Inicial", actor=self.user, unit_cost=Decimal("1"))

        def vender(*produtos):
            import uuid

            return create_sale(data={
                "idempotency_key": uuid.uuid4(), "channel": "direct",
                "items": [{"product_id": p.id, "quantity": 1, "unit_price": Decimal("5")} for p in produtos],
            }, actor=self.user)

        self.so_a = vender(self.a)
        self.a_e_b = vender(self.a, self.b)
        self.so_b = vender(self.b)

    def test_051_C5_filtro_por_produto(self):
        ids = [row["id"] for row in self.client.get(f"/api/v1/sales/?product={self.a.id}").json()["results"]]
        self.assertEqual(sorted(ids), sorted([str(self.so_a.id), str(self.a_e_b.id)]))
        self.assertEqual(self.client.get(f"/api/v1/sales/?product={self.b.id}").json()["count"], 2)


class HistoricoPaginadoTests(TestCase):
    """Spec 047-C3: o histórico do Estoque vem em páginas de 20 (`page_size`), com teto de 100."""

    def setUp(self):
        self.user = get_user_model().objects.create_superuser("historico-047")
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        product = Product.objects.create(name="Produto histórico")
        for _ in range(25):
            adjust_stock(product_id=product.id, delta=1, reason="Contagem", actor=self.user, unit_cost=Decimal("1"))

    def test_047_C3_pagina_de_20(self):
        body = self.client.get("/api/v1/movements/?page_size=20").json()
        self.assertEqual(body["count"], 25)
        self.assertEqual(len(body["results"]), 20)
        self.assertEqual(len(self.client.get("/api/v1/movements/?page_size=20&page=2").json()["results"]), 5)

    def test_047_C3_sem_page_size_continua_100_e_teto_de_100(self):
        self.assertEqual(len(self.client.get("/api/v1/movements/").json()["results"]), 25)
        Movement.objects.bulk_create([
            Movement(product=m.product, delta=1, reason="x", balance_after=m.balance_after, actor=self.user)
            for m in [Movement.objects.first()] * 120
        ])
        self.assertEqual(len(self.client.get("/api/v1/movements/?page_size=500").json()["results"]), 100)
