"""Anúncio reconhecido pelo SKU da loja (spec 064)."""

from django.db import connection
from django.test import SimpleTestCase
from django.test.utils import CaptureQueriesContext

from apps.inventory.models import Stock
from apps.marketplaces.domain import sku as rules
from apps.marketplaces.models import ListingProduct

from .base import ShopTest, ads_csv, order, orders_xlsx

URL = "/api/v1/marketplace/product-links/?channel=shopee"


class SkuRuleTest(SimpleTestCase):
    SKUS = {"SKU-DA-0002", "SKU-K-9X2"}

    def test_064_C3_quantidade_no_codigo(self):
        for code, expected in {
            "SKU-DA-0002": ("SKU-DA-0002", None), " sku-da-0002 ": ("SKU-DA-0002", None),
            "SKU-DA-0002x2": ("SKU-DA-0002", 2), "SKU-DA-0002 X 12": ("SKU-DA-0002", 12),
            "SKU-DA-0002*3": ("SKU-DA-0002", 3), "SKU-DA-0002x1": ("SKU-DA-0002", 1),
            # o código inteiro é um SKU da loja: o "X2" faz parte dele
            "SKU-K-9X2": ("SKU-K-9X2", None),
        }.items():
            with self.subTest(code):
                self.assertEqual(rules.read(code, self.SKUS), expected)

    def test_064_C2_codigo_que_nao_e_da_loja(self):
        for code in ("", "  ", "OUTRO", "SKU-DA-0002x0", "SKU-DA-0002x9999", "x2", "SKU-DA"):
            with self.subTest(code):
                self.assertIsNone(rules.read(code, self.SKUS))

    def test_064_C4_o_que_parece_kit(self):
        for title, variation in (("Boneco", "2"), ("Boneco", "Kit"), ("Kit Boneco", ""), ("Boneco", "3 peças"), ("Boneco", "Preto,2un"), ("Combo", "x")):
            with self.subTest((title, variation)):
                self.assertTrue(rules.looks_like_kit(title, variation))
        for title, variation in (("Boneco 2 em 1", "Preto"), ("Cabo 60W", "1 Desmontado"), ("Carregador", "30W"), ("Cabo", "USB 3.0,1 m"), ("Kite", "")):
            with self.subTest((title, variation)):
                self.assertFalse(rules.looks_like_kit(title, variation))
        # o produto da loja já é o kit: 1 item vendido é 1 unidade dele
        self.assertFalse(rules.looks_like_kit("Kit Sensorial Tomate", "", product="KIT 006 SENSORIAL"))
        self.assertTrue(rules.looks_like_kit("Kit Sensorial Tomate", "2 kits", product="KIT 006 SENSORIAL"))

    def test_064_C6_codigo_para_colocar_na_shopee(self):
        self.assertEqual((rules.code_for("SKU-DA-0002", 1), rules.code_for("SKU-DA-0002", 2)), ("SKU-DA-0002", "SKU-DA-0002x2"))


class SkuLinkTest(ShopTest):
    def setUp(self):
        super().setUp()
        self.sale(self.lamp, "50.00", reference="BASE000001")  # fixa a data inicial

    def send(self, number, sku, *, title="Anúncio novo", variation="", quantity=1, created="2026-11-12 09:30"):
        return self.imported(orders_xlsx(order(
            number, (title, variation, "50.00", quantity), created=created, **{"Número de referência SKU": sku}
        )))

    def rows(self):
        return {(r["title"], r["variation"]): r for r in self.client.get(URL).json()["results"]}

    def row(self, title="Anúncio novo", variation=""):
        return self.rows()[(title, variation)]

    def test_064_C1_sku_da_loja_liga_sozinho_e_so_aplicar_baixa_o_estoque(self):
        summary = self.send("SKU0000001", self.doll.sku.lower(), quantity=2)
        self.assertEqual(summary["by_sku"], 1)
        self.assertEqual((self.row()["product_id"], self.row()["units"]), (str(self.doll.pk), 1))
        case = self.cases()["SKU0000001"]
        self.assertEqual((case["situation"], [p["units"] for p in case["products"]]), ("new", [2]))
        self.assertEqual(Stock.objects.get(product=self.doll).quantity, 10)

    def test_064_C2_sem_sku_conhecido_pergunta(self):
        idle = self.product("Produto parado")
        idle.active = False
        idle.save()
        for number, sku in (("SKU0000001", ""), ("SKU0000002", "CODIGO-DE-FORA"), ("SKU0000003", idle.sku)):
            with self.subTest(sku):
                self.assertEqual(self.send(number, sku, title=f"Anúncio {number}")["by_sku"], 0)
                self.assertIsNone(self.row(f"Anúncio {number}")["product_id"])

    def test_064_C3_kit_com_quantidade_no_sku(self):
        self.send("SKU0000001", f"{self.doll.sku}x2", variation="2")
        row = self.row(variation="2")
        self.assertEqual((row["product_id"], row["units"], row["sku_status"]), (str(self.doll.pk), 2, "ok"))

    def test_064_C4_kit_sem_quantidade_pergunta_com_o_produto_preenchido(self):
        self.send("SKU0000001", self.doll.sku, variation="Kit com 2")
        row = self.row(variation="Kit com 2")
        self.assertEqual((row["product_id"], row["suggestion_id"], row["suggested_by"]), (None, str(self.doll.pk), "sku"))

    def test_064_C5_venda_cadastrada_vale_mais_que_o_sku(self):
        self.sale(self.lamp, "50.00", reference="SKU0000001")
        summary = self.send("SKU0000001", self.doll.sku)
        self.assertEqual((summary["learned"], summary["by_sku"]), (1, 0))
        row = self.row()
        self.assertEqual((row["product_id"], row["sku_status"], row["channel_sku"]), (str(self.lamp.pk), "other_product", self.doll.sku))

    def test_064_C5_escolha_do_dono_nao_e_trocada(self):
        self.send("SKU0000001", "")
        self.link("Anúncio novo", self.lamp, units=3)
        self.send("SKU0000002", self.doll.sku, created="2026-11-13 09:30")
        link = ListingProduct.objects.get()
        self.assertEqual((link.product, link.units), (self.lamp, 3))

    def test_vale_o_sku_do_pedido_mais_recente(self):
        self.send("SKU0000002", self.doll.sku, created="2026-11-20 09:30", title="A")
        ListingProduct.objects.all().delete()
        self.send("SKU0000001", self.lamp.sku, created="2026-11-12 09:30", title="A")
        self.assertEqual(self.row("A")["product_id"], str(self.doll.pk))

    def test_064_C6_situacao_do_sku_na_shopee(self):
        self.send("SKU0000001", "")
        self.link("Anúncio novo", self.doll, units=2)
        expected = f"{self.doll.sku}x2"
        self.assertEqual((self.row()["shop_sku"], self.row()["sku_status"]), (expected, "missing"))
        for day, sku, status in (
            (13, "CODIGO-DE-FORA", "different"), (14, self.doll.sku, "different"), (15, self.lamp.sku, "other_product"),
            (16, expected.lower(), "ok"), (17, "", "missing"),
        ):
            with self.subTest(sku):
                self.send(f"SKU00000{day}", sku, created=f"2026-11-{day} 09:30")
                self.assertEqual((self.row()["sku_status"], self.row()["channel_sku"]), (status, sku))

    def test_064_C6_anuncio_sem_pedido_nao_tem_situacao(self):
        self.upload(ads_csv("general", "01/11/2026", "30/11/2026", ("11111", "Só Ads", "5.00")), "ads.csv")
        self.link("Só Ads", self.doll, units=1)
        self.assertEqual((self.row("Só Ads")["sku_status"], self.row("Só Ads")["shop_sku"]), ("no_orders", self.doll.sku))

    def test_064_C7_lista_sem_uma_consulta_por_anuncio(self):
        self.send("SKU0000001", self.doll.sku, title="A")
        with CaptureQueriesContext(connection) as before:
            self.client.get(URL)
        queries = len(before)
        for number in range(2, 7):
            self.send(f"SKU000000{number}", self.doll.sku, title=f"Anúncio {number}")
        with self.assertNumQueries(queries):
            self.assertEqual(len(self.client.get(URL).json()["results"]), 6)
