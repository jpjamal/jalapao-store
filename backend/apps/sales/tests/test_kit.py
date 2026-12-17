"""Spec 069 — produto kit: um SKU que tira várias peças do estoque."""

import uuid
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.test import TestCase
from rest_framework.test import APIClient

from apps.catalog.models import KitPart, Product
from apps.inventory.models import Movement, Stock
from apps.inventory.services import adjust_stock, create_receipt
from apps.sales.models import SaleItemPart
from apps.sales.services import cancel_sale, create_sale, edit_sale, preview_sale


class KitBase(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_superuser("kit-069")
        self.charger = Product.objects.create(name="Carregador 30W Preto", cost_price=Decimal("20"))
        self.cable = Product.objects.create(name="Cabo Type-C 60W", cost_price=Decimal("8"))
        for product in (self.charger, self.cable):
            Stock.objects.create(product=product)
        adjust_stock(product_id=self.charger.id, delta=5, reason="Inicial", actor=self.user, unit_cost=Decimal("20"))
        adjust_stock(product_id=self.cable.id, delta=3, reason="Inicial", actor=self.user, unit_cost=Decimal("8"))
        self.kit = Product.objects.create(name="Carregador 30W Preto com cabo", is_kit=True, sale_price=Decimal("60"))
        Stock.objects.create(product=self.kit)
        KitPart.objects.create(kit=self.kit, part=self.charger, quantity=1)
        KitPart.objects.create(kit=self.kit, part=self.cable, quantity=1)

    def sell(self, quantity=1, product=None, extra=()):
        return create_sale(
            data=dict(
                idempotency_key=uuid.uuid4(), channel="direct",
                items=[dict(product_id=(product or self.kit).id, quantity=quantity, unit_price=Decimal("60")), *extra],
            ),
            actor=self.user,
        )

    def qty(self, product):
        return Stock.objects.get(product=product).quantity

    def edit(self, sale, **changes):
        sale.refresh_from_db()
        return edit_sale(
            sale_id=sale.id,
            data={"request_key": uuid.uuid4(), "expected_updated_at": sale.updated_at, **changes},
            actor=self.user,
        )


class VendaDoKitTests(KitBase):
    def test_c1_vender_tira_cada_peca_e_o_custo_e_a_soma(self):
        sale = self.sell(quantity=2)
        self.assertEqual((self.qty(self.charger), self.qty(self.cable)), (3, 1))
        self.assertEqual(self.qty(self.kit), 0)
        item = sale.items.get()
        self.assertEqual(item.product, self.kit)
        self.assertEqual(item.cost_total, Decimal("56.00"))
        self.assertEqual(sale.cost_total, Decimal("56.00"))
        self.assertEqual(sale.profit, Decimal("64.00"))
        parts = {p.product_id: (p.quantity, p.cost_total) for p in item.parts.all()}
        self.assertEqual(parts, {self.charger.id: (2, Decimal("40.00")), self.cable.id: (2, Decimal("16.00"))})
        self.assertFalse(Movement.objects.filter(product=self.kit).exists())

    def test_c2_cancelar_devolve_as_mesmas_pecas_mesmo_com_o_kit_mudado(self):
        sale = self.sell(quantity=2)
        KitPart.objects.filter(kit=self.kit, part=self.cable).update(quantity=3)
        cancel_sale(sale_id=sale.id, actor=self.user)
        self.assertEqual((self.qty(self.charger), self.qty(self.cable)), (5, 3))
        self.assertEqual(Stock.objects.get(product=self.charger).value, Decimal("100.00"))
        self.assertEqual(Stock.objects.get(product=self.cable).value, Decimal("24.00"))

    def test_c3_peca_sem_estoque_recusa_e_nada_sai(self):
        with self.assertRaises(ValidationError) as error:
            self.sell(quantity=4)
        self.assertIn("Cabo Type-C 60W", str(error.exception))
        self.assertIn("kit", str(error.exception))
        self.assertEqual((self.qty(self.charger), self.qty(self.cable)), (5, 3))

    def test_c3_kit_e_a_propria_peca_no_mesmo_pedido_usam_o_mesmo_estoque(self):
        with self.assertRaises(ValidationError):
            self.sell(quantity=2, extra=[dict(product_id=self.cable.id, quantity=2, unit_price=Decimal("15"))])
        sale = self.sell(quantity=2, extra=[dict(product_id=self.cable.id, quantity=1, unit_price=Decimal("15"))])
        self.assertEqual(self.qty(self.cable), 0)
        self.assertEqual(sale.cost_total, Decimal("64.00"))

    def test_c3_peca_inativa_ou_kit_sem_pecas_nao_vende(self):
        self.cable.active = False
        self.cable.save()
        with self.assertRaises(ValidationError) as error:
            self.sell()
        self.assertIn("Peça inativa", str(error.exception))
        empty = Product.objects.create(name="Kit vazio", is_kit=True)
        with self.assertRaises(ValidationError) as error:
            self.sell(product=empty)
        self.assertIn("não tem peças", str(error.exception))

    def test_previa_do_kit_mostra_o_custo_das_pecas(self):
        preview = preview_sale(data=dict(items=[dict(product_id=self.kit.id, quantity=1, unit_price=Decimal("60"))]))
        self.assertEqual(preview["items_cost"], Decimal("28.00"))

    def test_c4_kit_nao_recebe_entrada_de_estoque(self):
        with self.assertRaises(ValidationError):
            adjust_stock(product_id=self.kit.id, delta=1, reason="x", actor=self.user, unit_cost=Decimal("1"))
        with self.assertRaises(ValidationError):
            create_receipt(
                data=dict(idempotency_key=uuid.uuid4(), product_id=self.kit.id, quantity=1, unit_cost=Decimal("1"),
                          kind="purchase", occurred_on="2026-12-17"),
                actor=self.user,
            )

    def test_c7_editar_a_quantidade_ajusta_as_pecas_na_proporcao(self):
        KitPart.objects.filter(kit=self.kit, part=self.charger).delete()
        KitPart.objects.create(kit=self.kit, part=self.charger, quantity=2)
        sale = self.sell(quantity=1)
        self.assertEqual((self.qty(self.charger), self.qty(self.cable)), (3, 2))
        item = sale.items.get()
        self.edit(sale, items=[{"id": item.id, "unit_price": Decimal("60"), "quantity": 2}])
        self.assertEqual((self.qty(self.charger), self.qty(self.cable)), (1, 1))
        self.edit(sale, items=[{"id": item.id, "unit_price": Decimal("60"), "quantity": 1}])
        self.assertEqual((self.qty(self.charger), self.qty(self.cable)), (3, 2))
        item.refresh_from_db()
        self.assertEqual(item.cost_total, Decimal("48.00"))
        self.assertEqual({p.quantity for p in item.parts.all()}, {2, 1})
        self.edit(sale, items=[dict(product_id=self.charger.id, quantity=1, unit_price=Decimal("40"))],
                  remove_items=[item.id])
        self.assertEqual((self.qty(self.charger), self.qty(self.cable)), (4, 3))
        self.assertFalse(SaleItemPart.objects.exists())

    def test_c7_kit_novo_na_correcao_tira_as_pecas(self):
        sale = self.sell(product=self.charger)
        self.edit(sale, items=[{"id": sale.items.get().id, "unit_price": Decimal("60")},
                               dict(product_id=self.kit.id, quantity=1, unit_price=Decimal("60"))])
        self.assertEqual((self.qty(self.charger), self.qty(self.cable)), (3, 2))
        self.assertEqual(SaleItemPart.objects.count(), 2)


class CadastroDoKitTests(KitBase):
    def setUp(self):
        super().setUp()
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def create(self, **data):
        return self.client.post("/api/v1/products/", {"name": "Kit novo", "is_kit": True, **data}, format="json")

    def test_cria_kit_com_pecas_e_custo_da_soma(self):
        response = self.create(kit_parts=[{"part": str(self.charger.id), "quantity": 1},
                                          {"part": str(self.cable.id), "quantity": 2}])
        self.assertEqual(response.status_code, 201, response.data)
        self.assertTrue(response.data["sku"].startswith("SKU-KN-"))
        self.assertEqual(response.data["quantity"], 1)
        self.assertEqual(Decimal(response.data["cost_price"]), Decimal("36.00"))
        self.assertEqual(Decimal(response.data["average_cost"]), Decimal("36.00"))
        self.assertEqual([p["part_name"] for p in response.data["kit_parts"]], ["Carregador 30W Preto", "Cabo Type-C 60W"])

    def test_c5_lista_mostra_quantos_kits_da_para_montar(self):
        rows = self.client.get("/api/v1/products/?search=com cabo").data["results"]
        self.assertEqual(rows[0]["quantity"], 3)
        detail = self.client.get(f"/api/v1/products/{self.kit.id}/").data
        self.assertEqual(detail["quantity"], 3)
        names = {r["name"] for r in self.client.get("/api/v1/products/?in_stock=true&page_size=50").data["results"]}
        self.assertIn(self.kit.name, names)
        adjust_stock(product_id=self.cable.id, delta=-3, reason="Uso pessoal", actor=self.user)
        self.assertEqual(self.client.get(f"/api/v1/products/{self.kit.id}/").data["quantity"], 0)
        names = {r["name"] for r in self.client.get("/api/v1/products/?in_stock=false&page_size=50").data["results"]}
        self.assertIn(self.kit.name, names)

    def test_c4_kit_nao_entra_em_outro_kit_nem_nele_mesmo(self):
        response = self.create(kit_parts=[{"part": str(self.kit.id), "quantity": 1}])
        self.assertEqual(response.status_code, 400)
        self.assertIn("kit não entra em outro kit", str(response.data))
        response = self.client.patch(f"/api/v1/products/{self.kit.id}/",
                                     {"kit_parts": [{"part": str(self.kit.id), "quantity": 1}]}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_kit_precisa_de_peca_e_peca_nao_repete(self):
        self.assertEqual(self.create(kit_parts=[]).status_code, 400)
        self.assertEqual(self.create().status_code, 400)
        line = {"part": str(self.cable.id), "quantity": 1}
        self.assertEqual(self.create(kit_parts=[line, line]).status_code, 400)

    def test_produto_com_estoque_nao_vira_kit_e_peca_nao_vira_kit(self):
        response = self.client.patch(f"/api/v1/products/{self.charger.id}/", {"is_kit": True}, format="json")
        self.assertEqual(response.status_code, 400)
        fresh = Product.objects.create(name="Fonte")
        KitPart.objects.create(kit=self.kit, part=fresh, quantity=1)
        response = self.client.patch(f"/api/v1/products/{fresh.id}/", {"is_kit": True,
                                     "kit_parts": [{"part": str(self.cable.id), "quantity": 1}]}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_mudar_pecas_vale_so_para_as_proximas_vendas(self):
        sale = self.sell()
        response = self.client.patch(f"/api/v1/products/{self.kit.id}/",
                                     {"kit_parts": [{"part": str(self.charger.id), "quantity": 1}]}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(len(response.data["kit_parts"]), 1)
        self.assertEqual(SaleItemPart.objects.filter(item__sale=sale).count(), 2)

    def test_painel_nao_avisa_kit_sem_estoque(self):
        from apps.common.services.dashboard import attention
        from django.utils import timezone

        names = {item["name"] for item in attention(timezone.localdate())["out_of_stock"]["items"]}
        self.assertNotIn(self.kit.name, names)
