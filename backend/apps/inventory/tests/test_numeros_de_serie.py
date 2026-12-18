"""Specs 075 e 076: número de série de cada unidade, ligado ao pedido na saída, conferido na devolução e gerado na
produção das peças 3D. Dados inventados."""

import uuid
from datetime import date
from decimal import Decimal as D

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient

from apps.catalog.models import Product
from apps.inventory.domain.serials import next_serials, normalize_serial, serial_error
from apps.inventory.models import SaleSerial, SerialEvent, SerialUnit, Stock
from apps.inventory.services import adjust_stock, cancel_receipt, create_receipt
from apps.sales.services import cancel_sale, create_sale


class SerialDomainTests(SimpleTestCase):
    def test_075_c7_normaliza(self):
        self.assertEqual(normalize_serial("  ab12-cd/3 \n"), "AB12-CD/3")

    def test_075_c7_recusa(self):
        self.assertIn("Informe", serial_error(""))
        self.assertIn("espaço", serial_error("AB 12"))
        self.assertIn("64", serial_error("A" * 65))
        self.assertIn("caractere", serial_error("AB\x0012"))
        self.assertIsNone(serial_error("A" * 64))

    def test_076_sequencia(self):
        self.assertEqual(next_serials("LUM-LUA", 10, 2), ["LUM-LUA-0011", "LUM-LUA-0012"])
        self.assertEqual(next_serials("X", 9999, 1), ["X-10000"])


class Base(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_superuser("serie-admin", password="test-pass")
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.controle = self.product("Controle Teste", gtin="7891000100103")
        self.fone = self.product("Fone Teste")

    def product(self, name, qty=20, **extra):
        p = Product.objects.create(name=name, cost_price=D("10"), sale_price=D("50"), **extra)
        Stock.objects.create(product=p)
        if qty:
            adjust_stock(product_id=p.id, delta=qty, reason="Inicial", actor=self.user, unit_cost=D("10"))
        return p

    def sale(self, *items, ref="PED-1"):
        return create_sale(data={
            "idempotency_key": uuid.uuid4(), "channel": "direct", "reference": ref, "sold_on": date(2026, 12, 18),
            "items": [{"product_id": p.id, "quantity": q, "unit_price": D("50")} for p, q in items],
        }, actor=self.user)

    def read(self, sale, product, serial):
        return self.client.post(f"/api/v1/sales/{sale.id}/serials/", {"product_id": str(product.id), "serial": serial},
                                format="json")

    def sale_json(self, sale):
        return self.client.get(f"/api/v1/sales/{sale.id}/").json()


class SaleSerialTests(Base):
    def test_075_c1_grava_e_nao_duplica(self):
        sale = self.sale((self.controle, 2))
        first = self.read(sale, self.controle, " sn-001 ")
        self.assertEqual(first.status_code, 201, first.content)
        self.assertEqual(self.read(sale, self.controle, "SN-001").status_code, 201)
        self.assertEqual(SaleSerial.objects.filter(sale=sale, removed_at__isnull=True).count(), 1)
        unit = SerialUnit.objects.get(serial="SN-001")
        self.assertEqual((unit.product_id, unit.status, unit.source), (self.controle.id, "sold", "manufacturer"))
        self.assertEqual(list(unit.events.values_list("kind", flat=True)), ["sale"])
        item = next(i for i in self.sale_json(sale)["items"] if i["product"] == str(self.controle.id))
        self.assertEqual([s["serial"] for s in item["serials"]], ["SN-001"])

    def test_075_c2_nao_passa_da_quantidade(self):
        sale = self.sale((self.controle, 1))
        self.assertEqual(self.read(sale, self.controle, "SN-1").status_code, 201)
        response = self.read(sale, self.controle, "SN-2")
        self.assertEqual(response.status_code, 400)
        self.assertIn("serial", response.json()["errors"])

    def test_075_c2_produto_fora_do_pedido(self):
        sale = self.sale((self.controle, 1))
        self.assertEqual(self.read(sale, self.fone, "SN-1").status_code, 400)

    def test_075_c3_repetido_em_outro_pedido(self):
        first, second = self.sale((self.controle, 1), ref="PED-A"), self.sale((self.controle, 1), ref="PED-B")
        self.read(first, self.controle, "SN-9")
        response = self.read(second, self.controle, "SN-9")
        self.assertEqual(response.status_code, 400)
        self.assertIn("PED-A", response.json()["errors"]["serial"][0])

    def test_075_c3_pedido_cancelado_libera(self):
        first, second = self.sale((self.controle, 1), ref="PED-A"), self.sale((self.controle, 1), ref="PED-B")
        self.read(first, self.controle, "SN-9")
        cancel_sale(sale_id=first.id, actor=self.user)
        self.assertEqual(self.read(second, self.controle, "SN-9").status_code, 201)
        unit = SerialUnit.objects.get(serial="SN-9")
        self.assertEqual(SaleSerial.objects.filter(unit=unit).count(), 2)

    def test_075_c3_devolvida_pode_sair_de_novo(self):
        first, second = self.sale((self.controle, 1), ref="PED-A"), self.sale((self.controle, 1), ref="PED-B")
        self.read(first, self.controle, "SN-9")
        unit = SerialUnit.objects.get(serial="SN-9")
        self.assertEqual(self.client.post(f"/api/v1/serials/{unit.id}/return/", {}, format="json").status_code, 200)
        self.assertEqual(self.read(second, self.controle, "SN-9").status_code, 201)
        self.assertEqual(list(unit.events.values_list("kind", flat=True)), ["sale", "return", "sale"])

    def test_075_c4_numero_de_outro_produto(self):
        first, second = self.sale((self.fone, 1)), self.sale((self.controle, 1), ref="PED-B")
        self.read(first, self.fone, "SN-5")
        response = self.read(second, self.controle, "SN-5")
        self.assertEqual(response.status_code, 400)
        self.assertIn("Fone Teste", response.json()["errors"]["serial"][0])

    def test_075_c5_desfazer_leitura_por_engano_apaga(self):
        sale = self.sale((self.controle, 1))
        self.read(sale, self.controle, "SN-1")
        link = SaleSerial.objects.get(sale=sale)
        response = self.client.post(f"/api/v1/sales/{sale.id}/serials/{link.id}/unlink/", {}, format="json")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertFalse(SerialUnit.objects.filter(serial="SN-1").exists())
        self.assertFalse(SaleSerial.objects.exists())
        self.assertFalse(SerialEvent.objects.exists())
        self.assertEqual(response.json()["items"][0]["serials"], [])
        # a vaga volta: dá para ler outro número
        self.assertEqual(self.read(sale, self.controle, "SN-2").status_code, 201)

    def test_075_c5_desfazer_com_historico_guarda(self):
        first, second = self.sale((self.controle, 1), ref="PED-A"), self.sale((self.controle, 1), ref="PED-B")
        self.read(first, self.controle, "SN-1")
        cancel_sale(sale_id=first.id, actor=self.user)
        self.read(second, self.controle, "SN-1")
        link = SaleSerial.objects.get(sale=second)
        self.client.post(f"/api/v1/sales/{second.id}/serials/{link.id}/unlink/", {}, format="json")
        link.refresh_from_db()
        self.assertIsNotNone(link.removed_at)
        unit = link.unit
        unit.refresh_from_db()
        self.assertEqual(unit.status, "available")
        self.assertEqual(list(unit.events.values_list("kind", flat=True)), ["sale", "sale", "unlinked"])

    def test_075_c6_sem_numero(self):
        sale = self.sale((self.controle, 2))
        url = f"/api/v1/sales/{sale.id}/serials/skip/"
        self.assertEqual(self.client.post(url, {"product_id": str(self.controle.id)}, format="json").status_code, 200)
        self.read(sale, self.controle, "SN-1")
        self.assertEqual(self.client.post(url, {"product_id": str(self.controle.id)}, format="json").status_code, 400)
        item = self.sale_json(sale)["items"][0]
        self.assertEqual(item["serials_skipped"], 1)
        undo = f"/api/v1/sales/{sale.id}/serials/unskip/"
        self.assertEqual(self.client.post(undo, {"product_id": str(self.controle.id)}, format="json").status_code, 200)
        self.assertEqual(self.sale_json(sale)["items"][0]["serials_skipped"], 0)
        self.assertEqual(self.client.post(undo, {"product_id": str(self.controle.id)}, format="json").status_code, 400)

    def test_075_c7_numero_invalido(self):
        sale = self.sale((self.controle, 1))
        self.assertEqual(self.read(sale, self.controle, "AB 12").status_code, 400)
        self.assertFalse(SerialUnit.objects.exists())

    def test_075_c12_editar_pedido_nao_deixa_quantidade_abaixo_dos_numeros(self):
        sale = self.sale((self.controle, 2))
        self.read(sale, self.controle, "SN-1")
        self.read(sale, self.controle, "SN-2")
        with self.assertRaises(ValidationError):
            from apps.inventory.serials import check_item_quantity
            check_item_quantity(sale_id=sale.id, product_id=self.controle.id, quantity=1)

    def _edit(self, sale, quantity):
        from apps.sales.services import edit_sale

        sale.refresh_from_db()
        item = sale.items.get()
        return edit_sale(sale_id=sale.id, actor=self.user, data={
            "request_key": uuid.uuid4(), "expected_updated_at": sale.updated_at, "channel": sale.channel,
            "reference": sale.reference, "discount": sale.discount, "platform_fee": sale.platform_fee,
            "shipping_cost": sale.shipping_cost, "items": [{"id": item.id, "quantity": quantity, "unit_price": item.unit_price}],
        })

    def test_075_c12_pela_correcao_do_pedido(self):
        sale = self.sale((self.controle, 3))
        self.read(sale, self.controle, "SN-1")
        self.read(sale, self.controle, "SN-2")
        with self.assertRaises(ValidationError):
            self._edit(sale, 1)
        self.assertEqual(sale.items.get().quantity, 3)
        self.client.post(f"/api/v1/sales/{sale.id}/serials/skip/", {"product_id": str(self.controle.id)}, format="json")
        self._edit(sale, 2)
        item = sale.items.get()
        self.assertEqual((item.quantity, item.serials_skipped), (2, 0))

    def test_pedido_cancelado_nao_recebe_numero(self):
        sale = self.sale((self.controle, 1))
        cancel_sale(sale_id=sale.id, actor=self.user)
        self.assertEqual(self.read(sale, self.controle, "SN-1").status_code, 400)


class SerialLookupTests(Base):
    def test_075_c8_busca_e_historico(self):
        sale = self.sale((self.controle, 1), ref="PED-A")
        self.read(sale, self.controle, "SN-77")
        found = self.client.get("/api/v1/serials/", {"serial": "sn-77"}).json()["results"]
        self.assertEqual(len(found), 1)
        self.assertEqual(found[0]["product_name"], "Controle Teste")
        self.assertEqual([e["kind"] for e in found[0]["events"]], ["sale"])
        self.assertEqual(found[0]["events"][0]["sale_reference"], "PED-A")
        self.assertEqual(found[0]["open_sale"]["reference"], "PED-A")
        self.assertEqual(self.client.get("/api/v1/serials/", {"serial": "SN-7"}).json()["results"], [])

    def test_075_c9_devolucao(self):
        sale = self.sale((self.controle, 1), ref="PED-A")
        self.read(sale, self.controle, "SN-77")
        unit = SerialUnit.objects.get(serial="SN-77")
        response = self.client.post(f"/api/v1/serials/{unit.id}/return/", {"notes": "voltou riscado"}, format="json")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["status"], "returned")
        link = SaleSerial.objects.get(unit=unit)
        self.assertIsNotNone(link.returned_at)
        # devolver de novo sem ter saído: recusado, nada gravado
        again = self.client.post(f"/api/v1/serials/{unit.id}/return/", {}, format="json")
        self.assertEqual(again.status_code, 400)
        self.assertEqual(unit.events.filter(kind="return").count(), 1)

    def test_075_c11_lista_de_pedidos_sem_consulta_por_pedido(self):
        for n in range(3):
            sale = self.sale((self.controle, 1), (self.fone, 1), ref=f"PED-{n}")
            self.read(sale, self.controle, f"SN-{n}")
        before = self._queries_for_list()
        for n in range(3):
            sale = self.sale((self.controle, 1), ref=f"PED-X{n}")
            self.read(sale, self.controle, f"SN-X{n}")
        self.assertEqual(self._queries_for_list(), before)

    def _queries_for_list(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        with CaptureQueriesContext(connection) as ctx:
            self.client.get("/api/v1/sales/")
        return len(ctx.captured_queries)


class ProductionSerialTests(Base):
    def produce(self, product, qty, generate=True, kind="production"):
        return create_receipt(data={
            "idempotency_key": uuid.uuid4(), "product_id": product.id, "kind": kind, "quantity": qty,
            "unit_cost": D("5"), "occurred_on": date(2026, 12, 18), "supplier": "", "reference": "", "notes": "",
            "consume_supplies": False, "generate_serials": generate,
        }, actor=self.user)

    def test_076_c1_c2_sequencia_por_produto(self):
        lua = self.product("Luminária Lua", qty=0, sku="LUM-LUA")
        self.produce(lua, 2)
        receipt = self.produce(lua, 3)
        self.produce(self.fone, 1)
        serials = list(SerialUnit.objects.filter(product=lua).order_by("serial").values_list("serial", flat=True))
        self.assertEqual(serials, [f"LUM-LUA-000{n}" for n in range(1, 6)])
        self.assertEqual(SerialUnit.objects.filter(product=self.fone).count(), 1)
        self.assertEqual(SerialUnit.objects.filter(receipt=receipt).count(), 3)
        unit = SerialUnit.objects.get(serial="LUM-LUA-0005")
        self.assertEqual((unit.status, unit.source), ("available", "generated"))
        self.assertEqual(list(unit.events.values_list("kind", flat=True)), ["entry"])

    def test_076_c1_api_devolve_os_numeros(self):
        response = self.client.post("/api/v1/receipts/", {
            "idempotency_key": str(uuid.uuid4()), "product_id": str(self.fone.id), "kind": "production", "quantity": 2,
            "unit_cost": "5.00", "occurred_on": "2026-12-18", "consume_supplies": False, "generate_serials": True,
        }, format="json")
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(len(response.json()["serials"]), 2)

    def test_076_c3_sem_opcao_ou_compra(self):
        self.produce(self.fone, 2, generate=False)
        self.produce(self.fone, 2, kind="purchase")
        self.assertFalse(SerialUnit.objects.exists())

    def test_076_c5_cancelar_producao(self):
        receipt = self.produce(self.fone, 2)
        cancel_receipt(receipt_id=receipt.id, actor=self.user)
        units = SerialUnit.objects.filter(receipt=receipt)
        self.assertEqual(set(units.values_list("status", flat=True)), {"void"})
        self.assertEqual(SerialEvent.objects.filter(unit__in=units, kind="void").count(), 2)
        sale = self.sale((self.fone, 1))
        response = self.read(sale, self.fone, units.first().serial)
        self.assertEqual(response.status_code, 400)
        self.assertIn("cancelada", response.json()["errors"]["serial"][0])

    def test_076_c6_etiqueta_na_venda(self):
        self.produce(self.fone, 1)
        serial = SerialUnit.objects.get(product=self.fone).serial
        sale = self.sale((self.fone, 1), (self.controle, 1))
        self.assertEqual(self.read(sale, self.controle, serial).status_code, 400)
        self.assertEqual(self.read(sale, self.fone, serial).status_code, 201)
        unit = SerialUnit.objects.get(serial=serial)
        self.assertEqual(list(unit.events.values_list("kind", flat=True)), ["entry", "sale"])
        # número gerado pela loja não some ao desfazer: volta para a loja com o histórico
        link = SaleSerial.objects.get(unit=unit)
        self.client.post(f"/api/v1/sales/{sale.id}/serials/{link.id}/unlink/", {}, format="json")
        unit.refresh_from_db()
        self.assertEqual(unit.status, "available")
        self.assertEqual(list(unit.events.values_list("kind", flat=True)), ["entry", "sale", "unlinked"])


class CleanupMigrationTests(Base):
    produce = ProductionSerialTests.produce

    def test_limpa_leituras_desfeitas_antigas(self):
        from importlib import import_module

        from django.apps import apps as django_apps
        from django.utils import timezone

        cleanup = import_module("apps.inventory.migrations.0006_apagar_leituras_desfeitas").apagar
        sale = self.sale((self.controle, 2))
        self.read(sale, self.controle, "ENGANO-1")
        self.read(sale, self.controle, "SN-OK")
        engano = SerialUnit.objects.get(serial="ENGANO-1")
        # como ficava antes desta mudança: ligação marcada e unidade "na loja"
        SaleSerial.objects.filter(unit=engano).update(removed_at=timezone.now())
        SerialUnit.objects.filter(pk=engano.pk).update(status="available")
        SerialEvent.objects.create(unit=engano, kind="unlinked", sale=sale, actor=self.user)
        self.produce(self.fone, 1)
        cleanup(django_apps, None)
        self.assertFalse(SerialUnit.objects.filter(serial="ENGANO-1").exists())
        self.assertTrue(SerialUnit.objects.filter(serial="SN-OK").exists())
        self.assertEqual(SerialUnit.objects.filter(product=self.fone).count(), 1)
