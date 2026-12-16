"""Spec 063 — casos que a revisão independente achou: venda duplicada, venda refeita, relatórios cruzados."""

from datetime import date, datetime
from decimal import Decimal

from django.test import SimpleTestCase

from apps.finance.models import CashCategory, CashEntry
from apps.marketplaces.domain import ads
from apps.marketplaces.models import AdsReport, ChannelSettings, MarketplaceOrder
from apps.marketplaces.services.ads import active_reports
from apps.marketplaces.services.matching import sales_by_number
from apps.marketplaces.tests.base import ShopTest, ads_csv, order, orders_xlsx
from apps.sales.models import Sale

D = Decimal
LAMP = ("Luminária Teste 3D", "", "100.00", 1)
GENERAL_AD = ("58211111111", "Luminária Teste 3D")


class SimilarSaleTests(ShopTest):
    """063-C7: venda sem número parecida nunca é duplicada sem o dono responder."""

    def setUp(self):
        super().setUp()
        self.imported(orders_xlsx(order("PEDIDO0", LAMP, status="Cancelado")))
        self.link_lamp()

    def link_lamp(self):
        self.link("Luminária Teste 3D", self.lamp)

    def test_063_C7_a_venda_vai_para_o_pedido_de_liquido_igual(self):
        old = self.sale(self.lamp, "80", sold_on=date(2026, 11, 12))
        self.imported(orders_xlsx(
            order("PEDIDO1", LAMP, commission="30.00", created="2026-11-10 10:00"),
            order("PEDIDO2", LAMP, commission="20.00", created="2026-11-12 10:00"),
        ))
        cases = self.cases()
        self.assertEqual((cases["PEDIDO2"]["situation"], cases["PEDIDO2"]["sale"]["id"]), ("similar", str(old.pk)))
        # o outro também pode ser aquela venda: pergunta, não vem marcado para criar
        self.assertEqual((cases["PEDIDO1"]["situation"], cases["PEDIDO1"]["suggested"]), ("similar", None))
        self.assertIn("PEDIDO2", cases["PEDIDO1"]["message"])
        self.applied(PEDIDO1="create", PEDIDO2="link")
        self.assertEqual((Sale.objects.count(), self.stock(self.lamp)), (2, 8))

    def test_063_C7_duas_vendas_iguais_vao_para_dois_pedidos(self):
        first, second = (self.sale(self.lamp, "80", sold_on=date(2026, 11, 12)) for _ in range(2))
        self.imported(orders_xlsx(order("PEDIDO1", LAMP, commission="20.00"), order("PEDIDO2", LAMP, commission="20.00")))
        shown = {case["sale"]["id"] for case in self.cases().values()}
        self.assertEqual(shown, {str(first.pk), str(second.pk)})
        self.applied(PEDIDO1="link", PEDIDO2="link")
        self.assertEqual((Sale.objects.count(), self.cases()), (2, {}))

    def test_063_C7_venda_registrada_com_a_tela_aberta_nao_duplica(self):
        self.imported(orders_xlsx(order("PEDIDO1", LAMP, commission="20.00", created="2026-11-12 10:00")))
        case = self.cases()["PEDIDO1"]
        self.assertEqual(case["suggested"], "create")
        self.sale(self.lamp, "80", sold_on=date(2026, 11, 12))
        result = self.client.post("/api/v1/marketplace/reconciliation/apply/", {
            "orders": [{"id": case["id"], "action": "create"}]}, format="json").json()
        self.assertEqual((result["applied"], Sale.objects.count(), self.stock(self.lamp)), (0, 1, 9))

    def test_063_C7_numero_digitado_em_minuscula_e_a_mesma_venda(self):
        self.sale(self.lamp, "80", sold_on=date(2026, 11, 30), reference=" pedido1 ")
        self.imported(orders_xlsx(order("PEDIDO1", LAMP, commission="20.00")))
        self.assertEqual(self.cases()["PEDIDO1"]["situation"], "matched")
        self.assertEqual(list(sales_by_number(["PEDIDO1"])), ["PEDIDO1"])


class RemadeSaleTests(ShopTest):
    """063-C8: a venda foi cancelada por engano e registrada de novo com o número do pedido."""

    def setUp(self):
        super().setUp()
        self.imported(orders_xlsx(order("PEDIDO1", LAMP, commission="20.00", status="Enviado")))
        self.link("Luminária Teste 3D", self.lamp)
        self.first = self.applied(PEDIDO1="create").get()
        self.client.post(f"/api/v1/sales/{self.first.pk}/cancel/")
        self.again = self.sale(self.lamp, "80", reference="PEDIDO1", received=True)

    def test_063_C8_cancelamento_na_shopee_alcanca_a_venda_refeita(self):
        self.imported(orders_xlsx(order("PEDIDO1", LAMP, commission="20.00", status="Cancelado")))
        case = self.cases()["PEDIDO1"]
        self.assertEqual((case["situation"], case["sale"]["id"]), ("cancelled", str(self.again.pk)))
        self.applied(PEDIDO1="cancel")
        self.again.refresh_from_db()
        self.assertEqual((self.again.status, self.stock(self.lamp)), ("cancelled", 10))
        cash = sum(e.amount if e.direction == "in" else -e.amount for e in CashEntry.objects.all())
        self.assertEqual((cash, self.cases()), (0, {}))

    def test_venda_refeita_recebe_os_valores_do_pedido(self):
        case = self.cases()["PEDIDO1"]
        self.assertEqual((case["situation"], case["sale"]["id"]), ("matched", str(self.again.pk)))
        self.applied(PEDIDO1="complete")
        self.again.refresh_from_db()
        self.assertEqual((self.again.gross, self.again.net, self.again.external_id), (D(100), D(80), "PEDIDO1"))
        self.assertEqual((MarketplaceOrder.objects.get().sale_id, self.cases()), (self.again.pk, {}))


class ApplyTests(ShopTest):
    def setUp(self):
        super().setUp()
        self.old = self.sale(self.lamp, "80", reference="PEDIDO1", received=True)
        self.imported(orders_xlsx(order("PEDIDO1", LAMP, commission="19.50")))
        self.pk = self.cases()["PEDIDO1"]["id"]

    def send(self, action):
        return self.client.post("/api/v1/marketplace/reconciliation/apply/", {
            "orders": [{"id": self.pk, "action": action}]}, format="json").json()

    def test_063_C4_repetir_a_mesma_acao_passa_e_outra_acao_avisa(self):
        self.assertEqual(self.send("keep"), {"applied": 1, "failed": []})
        self.assertEqual(self.send("keep"), {"applied": 1, "failed": []})
        other = self.send("sheet")
        self.assertEqual((other["applied"], other["failed"][0]["order_id"]), (0, "PEDIDO1"))
        self.assertEqual(Sale.objects.get().net, D(80))

    def test_063_C6_planilha_menor_tira_do_caixa(self):
        self.imported(orders_xlsx(order("PEDIDO1", LAMP, commission="25.00")))
        self.assertEqual(self.send("sheet"), {"applied": 1, "failed": []})
        entry = CashEntry.objects.get(description="Correção de valor de venda")
        self.assertEqual((entry.direction, entry.amount, Sale.objects.get().net), ("out", D(5), D(75)))

    def test_063_C6_venda_a_receber_muda_sem_lancar_no_caixa(self):
        self.sale(self.lamp, "80", reference="PEDIDO2")
        self.imported(orders_xlsx(order("PEDIDO2", LAMP, commission="19.00")))
        before = CashEntry.objects.count()
        self.applied(PEDIDO2="sheet")
        self.assertEqual((CashEntry.objects.count(), Sale.objects.get(reference="PEDIDO2").net), (before, D(81)))

    def test_solicitacao_nao_aprovada_nao_e_devolucao(self):
        self.imported(orders_xlsx(order("PEDIDO1", LAMP, commission="19.50", **{
            "Status da Devolução / Reembolso": "Solicitação não aprovada"})))
        self.assertEqual(MarketplaceOrder.objects.get().status, "completed")


def report(start, end, own=None, shop="0", generated=None, other="0"):
    generated = generated or datetime(2026, 12, 31)
    return ads.Report(
        start=start, end=end, generated_on=generated.date(), generated_at=generated,
        own={key: D(value) for key, value in (own or {}).items()}, shop=D(shop), other=D(other),
    )


class CrossedReportsTests(SimpleTestCase):
    """063-C13: detalhado que cruza dois gerais só reparte o gasto, não muda o total de cada um."""

    def setUp(self):
        self.general = [
            report(date(2026, 11, 1), date(2026, 11, 30), shop="30.00"),
            report(date(2026, 12, 1), date(2026, 12, 15), shop="5.00"),
        ]

    def test_063_C13_detalhado_que_cruza_dois_gerais(self):
        for generated in (datetime(2026, 12, 30), datetime(2026, 12, 31, 23)):  # antes e depois dos gerais
            detailed = [report(date(2026, 11, 1), date(2026, 12, 15), {"a": "28.00", "b": "7.00"}, "35.00", generated)]
            whole = ads.spend_between(self.general, detailed, date(2026, 11, 1), date(2026, 12, 15))
            november = ads.spend_between(self.general, detailed, date(2026, 11, 1), date(2026, 11, 30))
            december = ads.spend_between(self.general, detailed, date(2026, 12, 1), date(2026, 12, 15))
            self.assertEqual((whole.total, november.total, december.total), (D("35.00"), D("30.00"), D("5.00")))
            self.assertEqual((whole.by_listing, whole.unallocated), ({"a": D("28.00"), "b": D("7.00")}, D("0.00")))
            self.assertTrue(whole.estimated)

    def test_detalhado_cortado_que_cobre_so_parte_deixa_o_resto_sem_anuncio(self):
        detailed = [report(date(2026, 11, 21), date(2026, 12, 10), {"a": "20.00"}, "20.00")]
        november = ads.spend_between(self.general, detailed, date(2026, 11, 1), date(2026, 11, 30))
        self.assertEqual((november.total, november.by_listing, november.unallocated),
                         (D("30.00"), {"a": D("10.00")}, D("20.00")))

    def test_outra_linha_sem_codigo_continua_no_total(self):
        general = [report(date(2026, 11, 1), date(2026, 11, 30), shop="12.00", other="8.00")]
        detailed = [report(date(2026, 11, 1), date(2026, 11, 30), {"a": "12.00"}, "12.00", datetime(2026, 12, 31, 23))]
        found = ads.spend_between(general, detailed, date(2026, 11, 1), date(2026, 11, 30))
        self.assertEqual((found.total, found.unallocated), (D("20.00"), D("8.00")))


class AdsFileTests(ShopTest):
    def setUp(self):
        super().setUp()
        self.sale(self.lamp, "80", sold_on=date(2026, 11, 1))

    def test_linha_sem_codigo_que_nao_e_a_campanha_fica_separada(self):
        self.imported(ads_csv("general", "01/11/2026", "30/11/2026", ("-", "Anúncio da loja", "8.00"), shop="12.00"))
        found = active_reports("shopee")["general"][0]
        self.assertEqual((found.shop, found.other), (D("12.00"), D("8.00")))

    def test_anuncio_com_duas_linhas_soma_tambem_os_cliques(self):
        self.imported(ads_csv("general", "01/11/2026", "30/11/2026", (*GENERAL_AD, "10.00", 7, 2, "200.00"),
                              (*GENERAL_AD, "1.00", 1, 0, "0.00")))
        metrics, = active_reports("shopee")["general"][0].metrics.values()
        self.assertEqual((metrics["clicks"], metrics["gmv"]), (8, D("200.00")))

    def test_063_C12_relatorio_do_mes_inteiro_gerado_no_meio_aceita_o_seguinte(self):
        self.imported(ads_csv("general", "01/12/2026", "31/12/2026", (*GENERAL_AD, "9.00"), generated="10/12/2026 12:00"))
        summary = self.imported(ads_csv("general", "01/12/2026", "15/12/2026", (*GENERAL_AD, "14.00")))
        self.assertEqual((summary["result"], len(summary["replaced"])), ("imported", 1))
        self.assertEqual(AdsReport.objects.filter(replaced_by__isnull=True).count(), 1)


class RechargeCategoryTests(ShopTest):
    """063-C14: sem relatório importado, trocar a recarga pelo gasto deixaria a despesa em zero."""

    def choose(self, category):
        return self.client.patch("/api/v1/marketplace/settings/", {"ads_category": category}, format="json")

    def test_063_C14_so_aceita_a_categoria_depois_do_primeiro_relatorio(self):
        category = CashCategory.objects.create(name="SHOPEE ADS", direction="out", counts_in_result=False)
        self.sale(self.lamp, "80", sold_on=date(2026, 11, 1))
        response = self.choose(str(category.pk))
        self.assertEqual(response.status_code, 400)
        self.assertIn("Dados Gerais", response.content.decode())
        self.imported(ads_csv("general", "01/11/2026", "30/11/2026", (*GENERAL_AD, "9.00")))
        self.assertEqual(self.choose(str(category.pk)).status_code, 200)
        self.assertEqual(self.choose(None).status_code, 200)
        category.refresh_from_db()
        self.assertFalse(category.counts_in_result)  # volta a ser como o dono tinha deixado
        self.assertIsNone(ChannelSettings.objects.get().ads_category)
