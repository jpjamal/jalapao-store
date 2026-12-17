"""Spec 071 — importação por blocos e etiquetas em lote. Dados sintéticos."""

from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient

from apps.catalog.models import KitPart
from apps.inventory.services import adjust_stock
from apps.marketplaces.models import ImportBatch
from apps.marketplaces.tests.base import ShopTest, order, orders_xlsx
from apps.sales.models import Sale, SaleLabel
from apps.sales.services import cancel_sale

ZPL = "~DGR:DEMO.GRF,4,1,FFFFFFFF^XA^FO0,0^XGR:DEMO.GRF,1,1^FS^XZ^XA^IDR:DEMO.GRF^XZ"


class EtiquetaPeloPedidoTests(ShopTest):
    def attach(self, order_id, zpl=ZPL):
        response = self.client.post("/api/v1/sales/attach-label/",
                                    {"order_id": order_id, "zpl": zpl, "source_name": "lote.txt"}, format="json")
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()

    def test_c1_guarda_no_pedido_com_o_numero(self):
        sale = self.sale(self.lamp, "50", reference="2612170ABCDEFG")
        result = self.attach(" 2612170abcdefg ")
        self.assertEqual(result["status"], "saved")
        self.assertEqual(result["sale_id"], str(sale.id))
        label = SaleLabel.objects.get(sale=sale)
        self.assertEqual((label.zpl, label.order_id, label.source_name), (ZPL, "2612170ABCDEFG", "lote.txt"))

    def test_c1_acha_pelo_numero_do_marketplace(self):
        sale = self.sale(self.lamp, "50", reference="2612170ABCDEFG")
        Sale.objects.filter(pk=sale.pk).update(reference="", external_id="2612170ABCDEFG", external_channel="shopee")
        self.assertEqual(self.attach("2612170ABCDEFG")["status"], "saved")

    def test_c2_pedido_com_etiqueta_nao_muda(self):
        sale = self.sale(self.lamp, "50", reference="2612170ABCDEFG")
        self.attach("2612170ABCDEFG")
        other = ZPL.replace("FFFFFFFF", "00000000")
        self.assertEqual(self.attach("2612170ABCDEFG", other)["status"], "has_label")
        self.assertEqual(SaleLabel.objects.get(sale=sale).zpl, ZPL)

    def test_c3_numero_sem_pedido_ou_de_pedido_cancelado_nao_guarda(self):
        self.assertEqual(self.attach("2612179ZZZZZZZ")["status"], "not_found")
        sale = self.sale(self.lamp, "50", reference="2612170ABCDEFG")
        cancel_sale(sale_id=sale.id, actor=self.user)
        self.assertEqual(self.attach("2612170ABCDEFG")["status"], "not_found")
        self.assertFalse(SaleLabel.objects.exists())

    def test_c1_dois_pedidos_com_o_mesmo_numero_nao_guarda(self):
        self.sale(self.lamp, "50", reference="2612170ABCDEFG")
        other = self.sale(self.doll, "40", reference="outro")
        Sale.objects.filter(pk=other.pk).update(external_id="2612170ABCDEFG", external_channel="mercado_livre")
        self.assertEqual(self.attach("2612170ABCDEFG")["status"], "ambiguous")
        self.assertFalse(SaleLabel.objects.exists())

    def test_072_c1_leitura_com_troca_comum_acha_o_pedido(self):
        sale = self.sale(self.lamp, "50", reference="2612186F9Q5CWT")
        result = self.attach("2612186F9QSCWT")
        self.assertEqual((result["status"], result["sale_id"], result["reference"]), ("saved", str(sale.id), "2612186F9Q5CWT"))
        self.assertEqual(SaleLabel.objects.get(sale=sale).order_id, "2612186F9Q5CWT")

    def test_072_c1_numero_exato_vence_o_parecido(self):
        exact = self.sale(self.lamp, "50", reference="2612186F9QSCWT")
        self.sale(self.doll, "40", reference="2612186F9Q5CWT")
        self.assertEqual(self.attach("2612186F9QSCWT")["sale_id"], str(exact.id))

    def test_072_c2_troca_que_combina_com_dois_pedidos_nao_guarda(self):
        self.sale(self.lamp, "50", reference="26121O0ABCDE5Z")
        self.sale(self.doll, "40", reference="2612100ABCDES2")
        self.assertEqual(self.attach("2612100ABCDE52")["status"], "ambiguous")
        self.assertFalse(SaleLabel.objects.exists())

    def test_zpl_invalido_e_recusado(self):
        response = self.client.post("/api/v1/sales/attach-label/", {"order_id": "X", "zpl": "texto"}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_sem_permissao_nao_guarda(self):
        viewer = get_user_model().objects.create_user("so-ve-071")
        client = APIClient()
        client.force_authenticate(viewer)
        response = client.post("/api/v1/sales/attach-label/", {"order_id": "X", "zpl": ZPL}, format="json")
        self.assertEqual(response.status_code, 403)


class BlocosTests(ShopTest):
    def send(self, content, expect):
        return self.client.post(
            "/api/v1/marketplace/imports/",
            {"file": SimpleUploadedFile("pedidos.xlsx", content), "expect": expect}, format="multipart",
        )

    def test_c5_bloco_aceita_so_o_seu_tipo(self):
        content = orders_xlsx(order("2611100AAAAAAA", ("Luminária", "", "50", 1)))
        response = self.send(content, "balance")
        self.assertEqual(response.status_code, 400)
        self.assertIn("Pedidos", str(response.json()))
        self.assertFalse(ImportBatch.objects.exists())
        self.assertEqual(self.send(content, "orders").status_code, 201)

    def test_c5_tipo_desconhecido_e_recusado(self):
        content = orders_xlsx(order("2611100AAAAAAA", ("Luminária", "", "50", 1)))
        self.assertEqual(self.send(content, "outro").status_code, 400)

    def test_c5_ultimo_envio_de_cada_tipo(self):
        self.imported(orders_xlsx(order("2611100AAAAAAA", ("Luminária", "", "50", 1))))
        last = self.client.get("/api/v1/marketplace/imports/last/").json()
        self.assertIsNotNone(last["orders"])
        self.assertIsNone(last["balance"])
        self.assertEqual(set(last), {"orders", "balance", "general", "detailed", "statement"})


class KitNaImportacaoTests(ShopTest):
    """069-C6: pedido da Shopee com o kit baixa as peças."""

    def test_pedido_com_kit_avisa_e_baixa_as_pecas(self):
        kit = self.product("Kit Luminária e Boneco")
        kit.is_kit = True
        kit.save()
        KitPart.objects.create(kit=kit, part=self.lamp, quantity=1)
        KitPart.objects.create(kit=kit, part=self.doll, quantity=2)
        self.imported(orders_xlsx(order("2611100AAAAAAA", ("Kit Luminária e Boneco", "", "15", 6))))
        self.link("Kit Luminária e Boneco", kit)
        case = self.cases()["2611100AAAAAAA"]
        self.assertIn("Boneco Teste: precisa de 12, há 10", case["message"])
        adjust_stock(product_id=self.doll.id, delta=2, reason="Compra", actor=self.user, unit_cost=Decimal("15"))
        case = self.cases()["2611100AAAAAAA"]
        self.assertEqual(case["situation"], "new", case["message"])
        self.applied(**{"2611100AAAAAAA": "create"})
        self.assertEqual((self.stock(self.lamp), self.stock(self.doll)), (4, 0))
        item = Sale.objects.get().items.get()
        self.assertEqual((item.product, item.parts.count()), (kit, 2))
