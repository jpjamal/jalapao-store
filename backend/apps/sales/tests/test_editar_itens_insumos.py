"""Spec 042 — editar itens, quantidades, insumos e a data da venda."""

import uuid
from datetime import date, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.core.exceptions import ValidationError
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TestCase, TransactionTestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.catalog.models import Product
from apps.finance.models import CashEntry
from apps.inventory.models import Stock
from apps.inventory.services import adjust_stock
from apps.sales.models import Sale, SaleRevision
from apps.sales.services import cancel_sale, create_sale, edit_sale, receive_sale
from apps.supplies.models import SaleSupply, Supply, SupplyCategory, SupplyStock
from apps.supplies.services import create_supply_receipt, register_supply_adjustment


class EditBase(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_superuser("edit-042")
        self.cup = Product.objects.create(name="Caneca", cost_price=Decimal("10"))
        self.lamp = Product.objects.create(name="Luminária", cost_price=Decimal("20"))
        adjust_stock(product_id=self.cup.id, delta=10, reason="Inicial", actor=self.user, unit_cost=Decimal("10"))
        adjust_stock(product_id=self.lamp.id, delta=5, reason="Inicial", actor=self.user, unit_cost=Decimal("20"))
        packaging = SupplyCategory.objects.get(name="Embalagens")
        self.box = Supply.objects.create(category=packaging, name="Caixa M")
        self.bag = Supply.objects.create(category=packaging, name="Saco")
        self.buy(self.box, 10, "2.00")
        # 5 sacos sem custo (já estavam em casa) e 5 comprados a R$ 0,30
        register_supply_adjustment(supply_id=self.bag.id, delta=5, reason="Saldo antigo", actor=self.user)
        self.buy(self.bag, 5, "0.30")

    def buy(self, supply, quantity, cost):
        create_supply_receipt(
            data=dict(
                idempotency_key=uuid.uuid4(), supply_id=supply.id, quantity=quantity, unit_cost=Decimal(cost),
                occurred_on=date(2026, 11, 1),
            ),
            actor=self.user,
        )

    def sell(self, supplies=None, quantity=2):
        return create_sale(
            data=dict(
                idempotency_key=uuid.uuid4(), channel="direct",
                items=[dict(product_id=self.cup.id, quantity=quantity, unit_price=Decimal("30"))],
                supplies=supplies if supplies is not None else [{"supply_id": self.box.id, "quantity": 2}],
            ),
            actor=self.user,
        )

    def edit(self, sale, **changes):
        sale.refresh_from_db()
        return edit_sale(
            sale_id=sale.id,
            data={"request_key": uuid.uuid4(), "expected_updated_at": sale.updated_at, **changes},
            actor=self.user,
        )

    def item_row(self, sale, product, **extra):
        item = sale.items.get(product=product)
        return {"id": item.id, "unit_price": item.unit_price, **extra}

    def qty(self, product):
        return Stock.objects.get(product=product).quantity

    def supply(self, supply):
        stock = SupplyStock.objects.get(supply=supply)
        return stock.quantity, stock.uncosted


class ItensTests(EditBase):
    def test_042_C1_diminuir_devolve_ao_estoque_e_recalcula(self):
        sale = self.sell()
        sale = self.edit(sale, items=[self.item_row(sale, self.cup, quantity=1)])
        self.assertEqual(self.qty(self.cup), 9)
        item = sale.items.get()
        self.assertEqual((item.quantity, item.cost_total), (1, Decimal("10.00")))
        # 30 de venda − 10 do produto − 4 de caixas
        self.assertEqual((sale.gross, sale.cost_total, sale.profit), (Decimal("30"), Decimal("10"), Decimal("16")))

    def test_042_C1_aumentar_e_adicionar_tira_pelo_custo_medio(self):
        sale = self.sell()
        sale = self.edit(
            sale,
            items=[
                self.item_row(sale, self.cup, quantity=4),
                {"product_id": self.lamp.id, "quantity": 1, "unit_price": Decimal("50")},
            ],
        )
        self.assertEqual((self.qty(self.cup), self.qty(self.lamp)), (6, 4))
        self.assertEqual(sale.items.get(product=self.lamp).cost_total, Decimal("20"))
        self.assertEqual((sale.gross, sale.cost_total), (Decimal("170"), Decimal("60")))
        self.assertEqual(sale.profit, Decimal("170") - Decimal("60") - Decimal("4"))

    def test_042_C1_remover_item_devolve_tudo(self):
        sale = self.sell()
        sale = self.edit(
            sale,
            items=[{"product_id": self.lamp.id, "quantity": 1, "unit_price": Decimal("50")}],
            remove_items=[sale.items.get().id],
        )
        self.assertEqual(self.qty(self.cup), 10)
        self.assertEqual(Stock.objects.get(product=self.cup).value, Decimal("100"))
        self.assertEqual([i.product_id for i in sale.items.all()], [self.lamp.id])

    def test_042_C2_sem_estoque_recusa_e_nada_muda(self):
        sale = self.sell()
        sale.refresh_from_db()
        before = (sale.updated_at, self.qty(self.cup), self.qty(self.lamp), self.supply(self.box))
        with self.assertRaises(ValidationError):
            self.edit(
                sale,
                items=[
                    self.item_row(sale, self.cup, quantity=1),
                    {"product_id": self.lamp.id, "quantity": 6, "unit_price": Decimal("50")},
                ],
                supplies=[{"supply_id": self.box.id, "quantity": 5}],
            )
        sale.refresh_from_db()
        self.assertEqual(before, (sale.updated_at, self.qty(self.cup), self.qty(self.lamp), self.supply(self.box)))
        self.assertFalse(SaleRevision.objects.filter(sale=sale).exists())

    def test_042_C3_venda_sem_item_produto_repetido_e_inativo_sao_recusados(self):
        sale = self.sell()
        with self.assertRaises(ValidationError):
            self.edit(sale, remove_items=[sale.items.get().id])
        with self.assertRaises(ValidationError):
            self.edit(sale, items=[{"product_id": self.cup.id, "quantity": 1, "unit_price": Decimal("1")}])
        Product.objects.filter(pk=self.lamp.pk).update(active=False)
        with self.assertRaises(ValidationError):
            self.edit(sale, items=[{"product_id": self.lamp.id, "quantity": 1, "unit_price": Decimal("1")}])


class InsumosTests(EditBase):
    def test_042_C4_insumo_a_menos_volta_e_o_custo_cai(self):
        sale = self.sell()
        sale = self.edit(sale, supplies=[{"supply_id": self.box.id, "quantity": 1}])
        self.assertEqual(self.supply(self.box), (9, 0))
        self.assertEqual(sale.supplies_cost, Decimal("2"))
        self.assertEqual(sale.profit, Decimal("60") - Decimal("20") - Decimal("2"))

    def test_042_C4_volta_primeiro_o_que_saiu_com_custo(self):
        # 6 sacos: 5 sem custo + 1 a R$ 0,30
        sale = self.sell(supplies=[{"supply_id": self.bag.id, "quantity": 6}])
        self.assertEqual(sale.supplies_cost, Decimal("0.30"))
        sale = self.edit(sale, supplies=[{"supply_id": self.bag.id, "quantity": 5}])
        line = sale.supply_lines.get()
        self.assertEqual((line.taken, line.zero_cost_qty, line.cost_total), (5, 5, Decimal("0")))
        self.assertEqual(self.supply(self.bag), (5, 0))
        sale = self.edit(sale, supplies=[{"supply_id": self.bag.id, "quantity": 3}])
        self.assertEqual(self.supply(self.bag), (7, 2))

    def test_042_C4_insumo_a_mais_sai_ate_onde_tem_e_avisa(self):
        sale = self.sell()
        sale = self.edit(sale, supplies=[{"supply_id": self.box.id, "quantity": 20}])
        line = sale.supply_lines.get()
        self.assertEqual((line.requested, line.taken), (20, 10))
        self.assertEqual(sale.supplies_cost, Decimal("20"))
        self.assertEqual(self.supply(self.box), (0, 0))

    def test_042_C4_trocar_insumo_e_tirar_tudo(self):
        sale = self.sell()
        sale = self.edit(sale, supplies=[{"supply_id": self.bag.id, "quantity": 1}])
        self.assertEqual(self.supply(self.box), (10, 0))
        self.assertEqual([line.supply_id for line in sale.supply_lines.all()], [self.bag.id])
        sale = self.edit(sale, supplies=[])
        self.assertFalse(sale.supply_lines.exists())
        self.assertEqual(sale.supplies_cost, Decimal("0"))

    def test_042_C4_filamento_novo_e_recusado(self):
        filaments, _ = SupplyCategory.objects.get_or_create(name="Filamentos", defaults={"is_filament": True})
        pla = Supply.objects.create(
            category=filaments, name="PLA", material="PLA", color="Preto",
            roll_weight_g=Decimal("1000"), roll_price=Decimal("100"),
        )
        sale = self.sell()
        with self.assertRaises(ValidationError):
            self.edit(sale, supplies=[{"supply_id": pla.id, "quantity": 10}])

    def test_042_C4_insumo_que_faltou_e_tentado_de_novo(self):
        sale = self.sell(supplies=[{"supply_id": self.box.id, "quantity": 12}])
        line = sale.supply_lines.get()
        self.assertEqual((line.requested, line.taken), (12, 10))
        self.buy(self.box, 5, "2.00")
        sale = self.edit(sale, supplies=[{"supply_id": self.box.id, "quantity": 12}])
        line = sale.supply_lines.get()
        self.assertEqual((line.requested, line.taken), (12, 12))
        self.assertEqual(self.supply(self.box), (3, 0))


class DataCaixaHistoricoTests(EditBase):
    def test_042_C5_data_da_venda_comeca_hoje_e_pode_ser_corrigida(self):
        sale = self.sell()
        self.assertEqual(sale.sold_on, timezone.localdate())
        past = timezone.localdate() - timedelta(days=10)
        sale = self.edit(sale, sold_on=past)
        self.assertEqual(sale.sold_on, past)
        with self.assertRaises(ValidationError):
            self.edit(sale, sold_on=timezone.localdate() + timedelta(days=1))

    def test_042_C5_lista_filtra_e_ordena_pela_data_da_venda(self):
        old = self.sell()
        self.edit(old, sold_on=date(2026, 1, 10))
        self.sell()
        client = APIClient()
        client.force_authenticate(self.user)
        listed = client.get("/api/v1/sales/?date_to=2026-01-31").json()["results"]
        self.assertEqual([row["id"] for row in listed], [str(old.id)])
        ordered = client.get("/api/v1/sales/").json()["results"]
        self.assertEqual(ordered[-1]["id"], str(old.id))
        self.assertEqual(ordered[-1]["sold_on"], "2026-01-10")

    def test_042_C6_venda_recebida_lanca_so_a_diferenca(self):
        sale = self.sell()
        receive_sale(sale_id=sale.id, actor=self.user)
        sale = self.edit(sale, items=[self.item_row(sale, self.cup, quantity=3)])
        adjust = CashEntry.objects.get(sale=sale, sale_revision__isnull=False)
        self.assertEqual((adjust.direction, adjust.amount), ("in", Decimal("30")))

    def test_042_C6_venda_a_receber_nao_lanca(self):
        sale = self.sell()
        self.edit(sale, items=[self.item_row(sale, self.cup, quantity=3)])
        self.assertFalse(CashEntry.objects.filter(sale=sale).exists())

    def test_042_C7_historico_guarda_itens_insumos_e_data(self):
        sale = self.sell()
        self.edit(
            sale,
            items=[self.item_row(sale, self.cup, quantity=1)],
            supplies=[{"supply_id": self.box.id, "quantity": 1}],
            sold_on=date(2026, 11, 2),
        )
        revision = SaleRevision.objects.get(sale=sale)
        self.assertEqual((revision.before["items"][0]["quantity"], revision.after["items"][0]["quantity"]), (2, 1))
        self.assertEqual((revision.before["supplies"][0]["taken"], revision.after["supplies"][0]["taken"]), (2, 1))
        self.assertEqual(revision.after["sold_on"], "2026-11-02")

    def test_042_C8_cancelar_depois_de_corrigir_devolve_o_que_ficou(self):
        sale = self.sell()
        receive_sale(sale_id=sale.id, actor=self.user)
        sale = self.edit(
            sale,
            items=[
                self.item_row(sale, self.cup, quantity=3),
                {"product_id": self.lamp.id, "quantity": 2, "unit_price": Decimal("50")},
            ],
            supplies=[{"supply_id": self.box.id, "quantity": 4}, {"supply_id": self.bag.id, "quantity": 6}],
        )
        cancel_sale(sale_id=sale.id, actor=self.user)
        self.assertEqual((self.qty(self.cup), self.qty(self.lamp)), (10, 5))
        self.assertEqual(Stock.objects.get(product=self.cup).value, Decimal("100"))
        self.assertEqual((self.supply(self.box), self.supply(self.bag)), ((10, 0), (10, 5)))
        refund = CashEntry.objects.get(sale=sale, description="Estorno de venda")
        self.assertEqual(refund.amount, sale.net)

    def test_042_C9_versao_velha_recusada_e_repeticao_nao_duplica(self):
        sale = self.sell()
        sale.refresh_from_db()
        data = {
            "request_key": uuid.uuid4(), "expected_updated_at": sale.updated_at,
            "items": [self.item_row(sale, self.cup, quantity=3)],
            "supplies": [{"supply_id": self.box.id, "quantity": 3}],
        }
        edit_sale(sale_id=sale.id, data=dict(data), actor=self.user)
        edit_sale(sale_id=sale.id, data=dict(data), actor=self.user)
        self.assertEqual((self.qty(self.cup), self.supply(self.box)), (7, (7, 0)))
        with self.assertRaises(ValidationError):
            edit_sale(sale_id=sale.id, data={**data, "request_key": uuid.uuid4()}, actor=self.user)


class PermissoesApiTests(EditBase):
    def client_with(self, *codenames):
        user = get_user_model().objects.create_user(f"limited-{uuid.uuid4().hex[:8]}")
        user.user_permissions.set(Permission.objects.filter(codename__in=codenames))
        client = APIClient()
        client.force_authenticate(user)
        return client

    def payload(self, sale, **extra):
        sale.refresh_from_db()
        item = sale.items.get()
        return {
            "request_key": str(uuid.uuid4()), "expected_updated_at": sale.updated_at.isoformat(),
            "items": [{"id": str(item.id), "unit_price": "30.00"}], **extra,
        }

    def test_042_C10_itens_exigem_estoque_e_insumos_exigem_insumos(self):
        sale = self.sell()
        client = self.client_with("view_sale", "change_sale")
        item = sale.items.get()
        more = self.payload(sale, items=[{"id": str(item.id), "unit_price": "30.00", "quantity": 3}])
        self.assertEqual(client.patch(f"/api/v1/sales/{sale.id}/", more, format="json").status_code, 403)
        boxes = self.payload(sale, supplies=[{"supply_id": str(self.box.id), "quantity": 1}])
        self.assertEqual(client.patch(f"/api/v1/sales/{sale.id}/", boxes, format="json").status_code, 403)
        self.assertEqual((self.qty(self.cup), self.supply(self.box)), (8, (8, 0)))
        # só o preço continua valendo com a permissão de alterar venda
        self.assertEqual(client.patch(f"/api/v1/sales/{sale.id}/", self.payload(sale), format="json").status_code, 200)

    def test_042_C10_api_completa_com_permissao(self):
        sale = self.sell()
        client = APIClient()
        client.force_authenticate(self.user)
        body = self.payload(
            sale,
            items=[{"product_id": str(self.lamp.id), "quantity": 1, "unit_price": "50.00"}],
            remove_items=[str(sale.items.get().id)],
            supplies=[{"supply_id": str(self.bag.id), "quantity": 1}],
            sold_on="2026-11-20",
        )
        response = client.patch(f"/api/v1/sales/{sale.id}/", body, format="json")
        self.assertEqual(response.status_code, 200, response.content)
        data = response.json()
        self.assertEqual([i["product_name"] for i in data["items"]], ["Luminária"])
        self.assertEqual(data["sold_on"], "2026-11-20")
        self.assertEqual([s["supply_name"] for s in data["supplies"]], ["Saco"])
        self.assertEqual(SaleSupply.objects.filter(sale=sale).count(), 1)


class DataDaVendaMigrationTests(TransactionTestCase):
    def test_042_C5_vendas_antigas_ficam_com_o_dia_do_registro(self):
        executor = MigrationExecutor(connection)
        latest = executor.loader.graph.leaf_nodes()
        before = [("sales", "0007_custo_dos_insumos_na_venda")]
        executor.migrate(before)
        try:
            old = executor.loader.project_state(before).apps
            user = old.get_model("accounts", "User").objects.create(username="migra-venda")
            OldSale = old.get_model("sales", "Sale")
            sale = OldSale.objects.create(
                channel="direct", idempotency_key=uuid.uuid4(), request_hash="x", net=0, profit=0, actor=user,
            )
            registered = timezone.make_aware(timezone.datetime(2026, 3, 15, 12, 0))
            OldSale.objects.filter(pk=sale.pk).update(created_at=registered)
            sale_id = sale.id
        finally:
            MigrationExecutor(connection).migrate(latest)
        self.assertEqual(Sale.objects.get(pk=sale_id).sold_on, date(2026, 3, 15))
