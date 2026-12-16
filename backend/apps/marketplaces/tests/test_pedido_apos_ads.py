"""Spec 065 — o Ads estimado e o lucro após Ads na lista de pedidos da loja."""

from decimal import Decimal

from django.db import connection
from django.test.utils import CaptureQueriesContext

from apps.marketplaces.tests.base import ShopTest, ads_csv, order, orders_xlsx
from apps.marketplaces.tests.test_ads import DOLL, LAMP
from apps.sales.models import Sale

D = Decimal


class ProfitAfterAdsTests(ShopTest):
    def setUp(self):
        super().setUp()
        green, blue = self.product("Boneco Verde", 9, "15.00"), self.product("Boneco Azul", 9, "15.00")
        self.imported(orders_xlsx(
            order("PEDIDO1", (LAMP[1], "", "100.00", 1), commission="20.00", created="2026-11-01 10:00"),
            order("PEDIDO2", (DOLL[1], "Verde", "60.00", 1), commission="12.00", created="2026-11-11 10:00"),
            order("PEDIDO3", (DOLL[1], "Azul", "60.00", 2), commission="24.00", created="2026-11-12 10:00"),
            order("PEDIDO4", (DOLL[1], "Azul", "60.00", 1), commission="12.00", created="2026-12-02 10:00"),
        ))
        self.link(LAMP[1], self.lamp)
        self.link(DOLL[1], green, variation="Verde")
        self.link(DOLL[1], blue, variation="Azul")
        self.client.patch("/api/v1/marketplace/settings/", {"ads_percent": "3"}, format="json")
        self.applied(PEDIDO1="create", PEDIDO2="create", PEDIDO3="create", PEDIDO4="create")
        self.imported(ads_csv("general", "01/11/2026", "30/11/2026", (*DOLL, "24.00"), (*LAMP, "5.00")))

    def rows(self, **params):
        response = self.client.get("/api/v1/sales/", params)
        self.assertEqual(response.status_code, 200, response.content)
        return {row["reference"]: row for row in response.json()["results"]}

    def test_065_C3_lucro_apos_ads_devolve_a_recarga_e_tira_o_ads_estimado(self):
        row = self.rows()["PEDIDO1"]
        # bruto 100, taxa 20, recarga retida 3, custo 20: lucro 57. Sem a recarga, 60; menos 5 de Ads, 55
        self.assertEqual((row["profit"], row["ads_withheld"], row["ads_estimated"], row["profit_after_ads"]),
                         ("57.00", "3.00", "5.00", "55.00"))

    def test_065_C3_igual_ao_pedido_importado(self):
        orders = self.client.get("/api/v1/marketplace/orders/").json()["results"]
        listed = self.rows()
        for found in orders:
            row = listed[found["order_id"]]
            self.assertEqual((found["ads_estimated"], found["profit_after_ads"]),
                             (row["ads_estimated"], row["profit_after_ads"]), found["order_id"])

    def test_065_C4_sem_relatorio_do_mes_nao_mostra_zero(self):
        row = self.rows()["PEDIDO4"]
        self.assertEqual((row["ads_estimated"], row["profit_after_ads"]), (None, None))

    def test_065_C4_venda_direta_e_cancelada_ficam_sem_valor(self):
        direct = self.sale(self.lamp, "90", reference="BALCAO", channel="direct")
        Sale.objects.filter(pk=direct.pk).update(sold_on="2026-11-05")
        Sale.objects.filter(reference="PEDIDO1").update(status="cancelled")
        rows = self.rows()
        self.assertIsNone(rows["BALCAO"]["profit_after_ads"])
        self.assertIsNone(rows["PEDIDO1"]["profit_after_ads"])

    def test_065_C5_a_soma_fecha_com_o_gasto_dos_anuncios(self):
        rows = self.rows()
        total = sum(D(rows[f"PEDIDO{n}"]["ads_estimated"]) for n in (1, 2, 3))
        self.assertEqual(total, D("29.00"))
        self.assertEqual((rows["PEDIDO2"]["ads_estimated"], rows["PEDIDO3"]["ads_estimated"]), ("8.00", "16.00"))

    def test_065_C6_consultas_nao_crescem_com_a_lista(self):
        def queries(size):
            with CaptureQueriesContext(connection) as found:
                self.client.get("/api/v1/sales/", {"page_size": size, "ordering": "sold_on"})
            return len(found.captured_queries)

        self.assertEqual(queries(1), queries(4))

    def test_anuncio_sem_gasto_no_mes_com_relatorio_mostra_zero(self):
        extra = self.sale(self.product("Sem anúncio", 2, "10.00"), "50", reference="PEDIDO9")
        Sale.objects.filter(pk=extra.pk).update(sold_on="2026-11-20")
        row = self.rows()["PEDIDO9"]
        self.assertEqual((row["ads_estimated"], row["profit_after_ads"]), ("0.00", row["profit"]))
