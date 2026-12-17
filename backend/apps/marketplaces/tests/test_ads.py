"""Spec 063 — gasto com Ads por período e produto, Resultado do negócio e o painel de lucro."""

from datetime import date, datetime
from decimal import Decimal

from django.test import SimpleTestCase

from apps.finance.models import CashCategory, CashEntry
from apps.marketplaces.domain import ads
from apps.marketplaces.domain.orders import looks_like_ads_recharge
from apps.marketplaces.models import AdsReport, ShopListing
from apps.marketplaces.tests.base import ShopTest, ads_csv, order, orders_xlsx
from apps.sales.models import Sale

D = Decimal


def report(start, end, own=None, shop="0", generated=None):
    generated = generated or datetime(2026, 12, 31)
    return ads.Report(
        start=date(2026, 11, start), end=date(2026, 11, end), generated_on=generated.date(), generated_at=generated,
        own={key: D(value) for key, value in (own or {}).items()}, shop=D(shop),
    )


class AdsRulesTests(SimpleTestCase):
    def spend(self, general, detailed, start, end):
        return ads.spend_between(general, detailed, date(2026, 11, start), date(2026, 11, end))

    def test_063_C13_anuncio_soma_o_proprio_e_a_parte_na_campanha(self):
        found = self.spend([report(1, 10, {"a": "30.00"}, "20.00")], [report(1, 10, {"a": "5.00", "b": "14.99"}, "20.00")],
                           1, 30)
        self.assertEqual(found.by_listing, {"a": D("35.00"), "b": D("14.99")})
        self.assertEqual((found.total, found.unallocated, found.estimated), (D("50.00"), D("0.01"), False))

    def test_063_C13_sem_o_detalhado_a_campanha_fica_sem_anuncio(self):
        found = self.spend([report(1, 10, {"a": "30.00"}, "20.00")], [], 1, 30)
        self.assertEqual((found.total, found.unallocated), (D("50.00"), D("20.00")))

    def test_063_C13_periodo_que_corta_o_relatorio_divide_por_dia(self):
        found = self.spend([report(1, 10, {"a": "30.00"}, "20.00")], [report(1, 10, {"b": "20.00"}, "20.00")], 6, 10)
        self.assertEqual((found.total, found.by_listing, found.estimated), (D("25.00"), {"a": D("15.00"), "b": D("10.00")},
                                                                            True))

    def test_as_partes_de_um_relatorio_somam_o_inteiro(self):
        general = [report(1, 7, {"a": "10.00"}, "0.01")]
        parts = [self.spend(general, [], day, day).total for day in range(1, 8)]
        self.assertLessEqual(abs(sum(parts) - D("10.01")), D("0.04"))

    def test_relatorio_gerado_no_meio_do_periodo_so_vale_ate_o_dia_em_que_foi_gerado(self):
        partial = report(1, 30, {"a": "10.00"}, generated=datetime(2026, 11, 10, 12))
        self.assertEqual((partial.days, partial.last_day_open), (10, True))
        self.assertEqual(self.spend([partial], [], 1, 10).total, D("10.00"))

    def test_detalhado_mais_novo_atualiza_o_total_da_campanha(self):
        old, new = datetime(2026, 12, 1, 10), datetime(2026, 12, 1, 12)
        found = self.spend([report(1, 10, shop="20.00", generated=old)], [report(1, 10, {"a": "20.50"}, "20.50", new)],
                           1, 10)
        self.assertEqual((found.total, found.unallocated), (D("20.50"), D("0.00")))

    def test_063_C12_relacao_entre_periodos(self):
        def relation(*days):
            return ads.relation(*(date(2026, 11, day) for day in days))

        self.assertEqual(relation(1, 15, 1, 7), ads.REPLACES)
        self.assertEqual(relation(1, 7, 1, 7), ads.REPLACES)
        self.assertEqual(relation(8, 14, 1, 7), ads.SEPARATE)
        self.assertEqual(relation(2, 5, 1, 7), ads.COVERED)
        self.assertEqual(relation(5, 9, 1, 7), ads.PARTIAL)

    def test_063_C13_dias_sem_relatorio(self):
        found = ads.gaps([report(5, 10), report(15, 20)], date(2026, 11, 1), date(2026, 11, 22))
        self.assertEqual([(a.day, b.day) for a, b in found], [(1, 4), (11, 14), (21, 22)])
        self.assertEqual(ads.gaps([report(1, 30)], date(2026, 11, 5), date(2026, 11, 9)), [])

    def test_anuncios_do_mesmo_produto_e_cores_do_mesmo_anuncio_ficam_juntos(self):
        groups = ads.groups({"a": {1, 2}, "b": {2}, "c": {3}})
        self.assertEqual(groups[("listing", "a")], groups[("product", 2)])
        self.assertEqual(groups[("listing", "b")], groups[("product", 1)])
        self.assertNotEqual(groups[("listing", "c")], groups[("product", 1)])

    def test_063_C6_o_que_parece_recarga(self):
        self.assertTrue(looks_like_ads_recharge(D("3.00"), D("100")))
        self.assertTrue(looks_like_ads_recharge(D("3.50"), D("100")))
        for missing in ("2.98", "3.51", "-3.00", "0"):
            self.assertFalse(looks_like_ads_recharge(D(missing), D("100")), missing)


LAMP, DOLL = ("58211111111", "Luminária Teste 3D"), ("58222222222", "Boneco Articulado")


class AdsImportTests(ShopTest):
    def setUp(self):
        super().setUp()
        self.sale(self.lamp, "80", sold_on=date(2026, 11, 1))  # data inicial: 01/11

    def test_063_C11_relatorio_anterior_a_data_inicial_e_ignorado(self):
        summary = self.imported(ads_csv("general", "01/10/2026", "31/10/2026", (*LAMP, "9.00")))
        self.assertEqual((summary["result"], AdsReport.objects.count()), ("before_start", 0))

    def test_063_C12_o_mesmo_arquivo_nao_conta_duas_vezes(self):
        content = ads_csv("general", "01/11/2026", "30/11/2026", (*LAMP, "9.00"))
        self.assertEqual([self.imported(content)["result"] for _ in range(2)], ["imported", "repeated"])
        self.assertEqual(self.performance()["totals"]["ads"], "9.00")

    def test_063_C12_relatorio_que_cobre_o_anterior_toma_o_lugar_dele(self):
        self.imported(ads_csv("general", "01/11/2026", "07/11/2026", (*LAMP, "9.00"), generated="08/11/2026 10:00"))
        summary = self.imported(ads_csv("general", "01/11/2026", "14/11/2026", (*LAMP, "15.00")))
        self.assertEqual(summary["replaced"], [["2026-11-01", "2026-11-07"]])
        self.assertEqual(self.performance()["totals"]["ads"], "15.00")

    def test_063_C12_sobreposicao_parcial_periodo_contido_e_relatorio_velho_sao_recusados(self):
        self.imported(ads_csv("general", "05/11/2026", "20/11/2026", (*LAMP, "9.00")))
        refused = {
            "dobro": ads_csv("general", "15/11/2026", "25/11/2026"),
            "Este período já está": ads_csv("general", "06/11/2026", "10/11/2026"),
            "mais novo": ads_csv("general", "01/11/2026", "30/11/2026", generated="21/11/2026 08:00"),
        }
        for text, content in refused.items():
            response = self.upload(content)
            self.assertEqual(response.status_code, 400)
            self.assertIn(text, response.json()["errors"]["file"][0])
        self.assertEqual(AdsReport.objects.count(), 1)

    def test_dia_aberto_na_exportacao_vira_aviso(self):
        self.assertEqual(
            self.imported(ads_csv("general", "01/12/2026", "16/12/2026", (*LAMP, "9.00")))["open_day"], "2026-12-16")
        self.assertIsNone(self.imported(ads_csv("general", "01/11/2026", "30/11/2026", (*LAMP, "9.00")))["open_day"])

    def test_anuncio_que_muda_de_titulo_continua_o_mesmo(self):
        self.imported(orders_xlsx(order("PEDIDO1", (LAMP[1], "", "100.00", 1)),
                                  order("PEDIDO2", ("Luminária Nova 3D", "", "100.00", 1))))
        self.assertEqual(ShopListing.objects.count(), 2)
        self.imported(ads_csv("general", "01/11/2026", "30/11/2026", (*LAMP, "9.00")))
        self.imported(ads_csv("general", "01/12/2026", "15/12/2026", (LAMP[0], "Luminária Nova 3D", "4.00")))
        listing = ShopListing.objects.get()
        self.assertEqual((listing.item_id, listing.order_lines.count(), listing.titles.count()), (LAMP[0], 2, 2))

    def performance(self, **params):
        response = self.client.get("/api/v1/marketplace/performance/", {"periodo": "ano", **params})
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()


class PerformanceTests(ShopTest):
    def setUp(self):
        super().setUp()
        green, blue = self.product("Boneco Verde", 5, "15.00"), self.product("Boneco Azul", 5, "15.00")
        self.imported(orders_xlsx(
            order("PEDIDO1", (LAMP[1], "", "100.00", 1), commission="20.00", created="2026-11-01 10:00"),
            order("PEDIDO2", (DOLL[1], "Verde", "60.00", 1), commission="12.00", created="2026-11-11 10:00"),
            order("PEDIDO3", (DOLL[1], "Azul", "60.00", 2), commission="24.00", created="2026-12-02 10:00"),
        ))
        self.link(LAMP[1], self.lamp)
        self.link(DOLL[1], green, variation="Verde")
        self.link(DOLL[1], blue, variation="Azul")
        self.client.patch("/api/v1/marketplace/settings/", {"ads_percent": "3"}, format="json")
        self.applied(PEDIDO1="create", PEDIDO2="create", PEDIDO3="create")
        self.imported(ads_csv("general", "01/11/2026", "30/11/2026", (*DOLL, "18.00"), shop="12.00"))
        self.imported(ads_csv("detailed", "01/11/2026", "30/11/2026", (*DOLL, "6.00"), (*LAMP, "5.00"),
                              ("58233333333", "Anúncio sem produto", "1.00"), shop="12.00"))

    def get(self, **params):
        response = self.client.get("/api/v1/marketplace/performance/", {
            "periodo": "personalizado", "de": "2026-11-01", "ate": "2026-11-30", **params})
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()

    def test_063_C15_para_onde_foi_o_dinheiro_fecha_no_centavo(self):
        totals = self.get(ate="2026-12-16")["totals"]
        parts = ("discount", "fees", "shipping", "cost", "supplies", "ads", "profit_after")
        self.assertEqual(D(totals["gross"]), sum(D(totals[name]) for name in parts))
        # 280 de venda; 56 de taxa; custo 20 + 15 + 30; a recarga retida volta no lucro antes dos Ads
        self.assertEqual((totals["gross"], totals["withheld"], totals["profit_before"], totals["ads"],
                          totals["profit_after"]), ("280.00", "8.40", "159.00", "30.00", "129.00"))

    def test_063_C13_por_produto_junta_as_cores_e_fecha_com_o_total(self):
        body = self.get()
        rows = {row["name"]: row for row in body["products"]}
        doll = rows["Boneco Azul"]
        self.assertEqual((doll["products"], doll["units"], doll["ads"], doll["ads_per_unit"]),
                         (["Boneco Azul", "Boneco Verde"], 1, "24.00", "24.00"))
        self.assertEqual((rows["Anúncio sem produto"]["linked"], rows["Anúncio sem produto"]["ads"]), (False, "1.00"))
        self.assertEqual((rows["Luminária Teste"]["profit_before"], rows["Luminária Teste"]["profit_after"]),
                         ("60.00", "55.00"))
        self.assertEqual(sum(D(row["ads"]) for row in body["products"]) + D(body["unallocated"]),
                         D(body["totals"]["ads"]))

    def test_por_marketplace_mes_e_lacunas(self):
        body = self.get(channel="")
        shopee = next(row for row in body["channels"] if row["channel"] == "shopee")
        self.assertEqual((shopee["gross"], shopee["ads"]), ("160.00", "30.00"))
        self.assertEqual([(row["month"], row["ads"], row["partial"]) for row in body["monthly"]],
                         [("2026-11", "30.00", False), ("2026-12", "0.00", True)])
        self.assertEqual(self.get(ate="2026-12-16")["coverage"]["gaps"], [["2026-12-01", "2026-12-15"]])

    def test_063_C11_relatorio_que_comeca_antes_da_data_inicial_conta_so_os_dias_de_dentro(self):
        from apps.marketplaces.models import ChannelSettings

        ChannelSettings.objects.update(counting_from=date(2026, 11, 16))
        body = self.get()
        self.assertEqual((body["totals"]["ads"], body["estimated"]), ("15.00", True))  # 15 de 30 dias

    def test_lista_de_pedidos_traz_ads_retido_e_estimado(self):
        body = self.client.get("/api/v1/marketplace/orders/", {"ordering": "ordered_at"}).json()
        rows = {row["order_id"]: row for row in body["results"]}
        self.assertEqual((rows["PEDIDO1"]["ads_withheld"], rows["PEDIDO1"]["ads_estimated"]), ("3.00", "5.00"))
        self.assertEqual((rows["PEDIDO2"]["fees"], rows["PEDIDO2"]["ads_estimated"]), ("12.00", "24.00"))
        self.assertIsNone(rows["PEDIDO3"]["ads_estimated"])  # dezembro ainda sem relatório (065-C4)
        found = self.client.get("/api/v1/marketplace/orders/", {"search": "boneco", "date_to": "2026-11-30"}).json()
        self.assertEqual([row["order_id"] for row in found["results"]], ["PEDIDO2"])
        page = self.client.get("/api/v1/marketplace/orders/", {"page_size": 1}).json()
        self.assertEqual((page["count"], len(page["results"])), (3, 1))

    def test_lista_de_pedidos_usa_a_data_da_venda_como_os_totais(self):
        Sale.objects.filter(reference="PEDIDO1").update(sold_on=date(2026, 12, 1))  # pedido de 01/11, venda de 01/12
        found = self.client.get("/api/v1/marketplace/orders/", {"date_from": "2026-12-01", "date_to": "2026-12-01"}).json()
        self.assertEqual([(row["order_id"], row["ordered_on"], row["sold_on"]) for row in found["results"]],
                         [("PEDIDO1", "2026-11-01", "2026-12-01")])

    def test_sem_nada_importado_a_tela_abre(self):
        body = self.get(channel="mercado_livre")
        self.assertEqual((body["totals"]["gross"], body["credit"], body["counting_from"]), ("0.00", None, None))


class BusinessResultTests(ShopTest):
    """063-C14: no Resultado do negócio o Ads conta uma vez só."""

    def setUp(self):
        super().setUp()
        self.recharges = CashCategory.objects.create(name="SHOPEE ADS", direction="out", counts_in_result=True)
        CashEntry.objects.create(direction="out", amount=D("50"), description="Recarga", occurred_on=date(2026, 11, 5),
                                 actor=self.user, category=self.recharges)
        self.sale(self.lamp, "77", reference="PEDIDO1", received=True)  # lucro 57, com 3,00 retidos
        self.imported(orders_xlsx(order("PEDIDO1", (LAMP[1], "", "100.00", 1), commission="20.00",
                                        created="2026-11-10 10:00")))
        self.applied(PEDIDO1="ads")
        self.imported(ads_csv("general", "10/11/2026", "30/11/2026", (*LAMP, "30.00")))

    def today(self):
        today = self.client.get("/api/v1/dashboard/").json()["today"]
        return D(today["business_result"]), D(today["cash_balance"])

    def choose(self, category):
        return self.client.patch("/api/v1/marketplace/settings/", {"ads_category": category}, format="json")

    def test_063_C14_a_despesa_troca_de_recarga_para_gasto_e_o_caixa_nao_muda(self):
        self.assertEqual(self.today(), (D("7"), D("27")))  # 57 − 50; caixa 77 − 50
        body = self.client.get("/api/v1/marketplace/settings/").json()
        self.assertEqual(body["suggested_category"], str(self.recharges.pk))
        self.assertEqual(self.choose(str(self.recharges.pk)).status_code, 200)
        # lucro 57 já sem os 3 retidos, então dos 30 gastos faltam 27: 57 − 27 = 30
        self.assertEqual(self.today(), (D("30"), D("27")))
        self.choose(None)
        self.assertEqual(self.today(), (D("7"), D("27")))

    def test_063_C24_a_conta_do_resultado_fecha_com_ads_separado(self):
        def parts():
            today = self.client.get("/api/v1/dashboard/").json()["today"]
            return today, {key: D(value) for key, value in today["result_parts"].items()}

        today, before = parts()
        self.assertEqual(before["ads"], 0)
        self.choose(str(self.recharges.pk))
        for today, found in ((today, before), parts()):
            total = D(today["realized_profit"]) + found["manual"] - found["supplies"] - found["ads"] + found["ads_free"]
            self.assertEqual(total, D(today["business_result"]))
        self.assertGreater(found["ads"], 0)

    def test_063_C14_a_categoria_ligada_nao_volta_a_contar_pela_tela_do_caixa(self):
        self.choose(str(self.recharges.pk))
        path = f"/api/v1/cash-categories/{self.recharges.pk}/"
        response = self.client.patch(path, {"counts_in_result": True}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.client.patch(path, {"name": "Recarga Ads"}, format="json").status_code, 200)

    def test_credito_de_ads_conta_so_desde_a_data_inicial(self):
        self.choose(str(self.recharges.pk))
        body = self.client.get("/api/v1/marketplace/performance/", {"periodo": "ano"}).json()
        # a recarga de 05/11 é anterior à primeira venda (10/11)
        self.assertEqual(body["credit"], {
            "configured": True, "until": None, "recharged": "0.00", "withheld": "3.00", "free": "0.00",
            "spent": "30.00", "balance": "-27.00",
        })

    def test_categoria_de_entrada_ou_do_sistema_e_recusada(self):
        income = CashCategory.objects.create(name="Receita x", direction="in")
        self.assertEqual(self.choose(str(income.pk)).status_code, 400)
