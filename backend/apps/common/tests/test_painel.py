"""Spec 045 — painel com período, comparação, série mensal, canais, produtos e "precisa de atenção"."""

import uuid
from datetime import date, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.catalog.models import PrintingComponent, PrintingProfile, Product
from apps.common.services import dashboard
from apps.inventory.models import Stock
from apps.sales.models import Sale, SaleItem
from apps.supplies.models import ProductSupply, Supply, SupplyCategory, SupplyStock

HOJE = date(2026, 11, 29)


class PeriodoTests(SimpleTestCase):
    def test_045_C1_este_mes_e_o_anterior_do_mesmo_tamanho(self):
        p = dashboard.period_bounds("mes", None, None, HOJE)
        # 1 a 29/11 (29 dias); o anterior tem 29 dias e termina no dia antes: 03/10 a 31/10
        self.assertEqual((p.start, p.end), (date(2026, 11, 1), HOJE))
        self.assertEqual((p.previous_start, p.previous_end), (date(2026, 10, 3), date(2026, 10, 31)))

    def test_045_C1_mes_passado_ultimos_30_dias_ano_e_personalizado(self):
        mes = dashboard.period_bounds("mes_passado", None, None, HOJE)
        self.assertEqual((mes.start, mes.end), (date(2026, 10, 1), date(2026, 10, 31)))
        self.assertEqual((mes.previous_start, mes.previous_end), (date(2026, 8, 31), date(2026, 9, 30)))
        trinta = dashboard.period_bounds("30d", None, None, HOJE)
        self.assertEqual((trinta.start, trinta.end), (date(2026, 10, 31), HOJE))
        ano = dashboard.period_bounds("ano", None, None, HOJE)
        self.assertEqual(ano.start, date(2026, 1, 1))
        livre = dashboard.period_bounds("personalizado", date(2026, 11, 10), date(2026, 11, 19), HOJE)
        self.assertEqual((livre.previous_start, livre.previous_end), (date(2026, 10, 31), date(2026, 11, 9)))


class PainelBase(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_superuser("painel-045")
        self.caneca = Product.objects.create(name="Caneca")
        self.luminaria = Product.objects.create(name="Luminária")
        Stock.objects.create(product=self.caneca, quantity=3, value=Decimal("30"))
        Stock.objects.create(product=self.luminaria, quantity=0, value=Decimal("0"))

    def venda(self, dia, gross, profit, channel="direct", status="confirmed", deleted=False, received=True,
              itens=()):
        sale = Sale.objects.create(
            channel=channel, sold_on=dia, idempotency_key=uuid.uuid4(), request_hash="x", gross=Decimal(gross),
            net=Decimal(gross), profit=Decimal(profit), status=status, actor=self.user,
            received_at=timezone.now() if received else None,
            deleted_at=timezone.now() if deleted else None,
        )
        for produto, qtd, preco, custo in itens:
            SaleItem.objects.create(sale=sale, product=produto, product_name=produto.name, quantity=qtd,
                                    unit_price=Decimal(preco), unit_cost=Decimal(custo) / qtd,
                                    cost_total=Decimal(custo))
        return sale


class MetricasTests(PainelBase):
    def test_045_C1_numeros_do_periodo_e_do_anterior(self):
        self.venda(date(2026, 11, 5), "100", "40")
        self.venda(date(2026, 11, 20), "300", "60")
        self.venda(date(2026, 10, 20), "200", "50")  # período anterior (03/10 a 31/10)
        # não entram: cancelada, excluída e fora dos dois períodos
        self.venda(date(2026, 11, 6), "999", "999", status="cancelled")
        self.venda(date(2026, 11, 7), "999", "999", status="cancelled", deleted=True)
        self.venda(date(2026, 9, 1), "999", "999")
        p = dashboard.period_bounds("mes", None, None, HOJE)
        m = dashboard.period_metrics(p.start, p.end)
        self.assertEqual((m["gross"], m["profit"], m["count"], m["ticket"]), (Decimal("400"), Decimal("100"), 2, Decimal("200")))
        self.assertEqual(m["margin"], Decimal("25.0"))
        resumo = dashboard.period_summary(p)
        self.assertEqual(resumo["previous"]["gross"], Decimal("200"))
        self.assertEqual(resumo["change"]["gross_pct"], Decimal("100.0"))  # 400 sobre 200
        self.assertEqual(resumo["change"]["margin_pp"], Decimal("0.0"))  # 25% e 25%

    def test_045_C1_sem_vendas_no_anterior_nao_tem_variacao(self):
        self.venda(date(2026, 11, 5), "100", "40")
        resumo = dashboard.period_summary(dashboard.period_bounds("mes", None, None, HOJE))
        self.assertIsNone(resumo["change"]["gross_pct"])
        self.assertIsNone(resumo["previous"]["margin"])


class SerieMensalTests(PainelBase):
    def test_045_C2_doze_meses_em_ordem_com_os_vazios(self):
        self.venda(date(2026, 11, 2), "100", "30")
        self.venda(date(2026, 6, 15), "50", "-10")
        self.venda(date(2025, 11, 30), "999", "999")  # 13 meses atrás: fora
        serie = dashboard.monthly_series(HOJE)
        self.assertEqual([m["month"] for m in serie][:2], ["2025-12", "2026-01"])
        self.assertEqual(len(serie), 12)
        self.assertEqual(serie[-1], {"month": "2026-11", "gross": Decimal("100"), "profit": Decimal("30"), "partial": True})
        junho = next(m for m in serie if m["month"] == "2026-06")
        self.assertEqual((junho["profit"], junho["partial"]), (Decimal("-10"), False))
        self.assertEqual(next(m for m in serie if m["month"] == "2026-01")["gross"], Decimal("0"))


class CanaisEProdutosTests(PainelBase):
    def test_045_C3_canais_e_top_produtos_batem_com_a_soma(self):
        self.venda(date(2026, 11, 3), "100", "40", channel="mercado_livre",
                   itens=[(self.caneca, 2, "50", "20")])
        self.venda(date(2026, 11, 4), "60", "10", channel="direct",
                   itens=[(self.luminaria, 1, "60", "45")])
        self.venda(date(2026, 11, 8), "30", "12", channel="mercado_livre",
                   itens=[(self.caneca, 1, "30", "10")])
        p = dashboard.period_bounds("mes", None, None, HOJE)
        canais = dashboard.by_channel(p.start, p.end)
        self.assertEqual([c["channel"] for c in canais], ["mercado_livre", "direct"])
        self.assertEqual(canais[0]["gross"], Decimal("130"))
        self.assertEqual(canais[0]["label"], "Mercado Livre")
        self.assertEqual(sum(c["gross"] for c in canais), dashboard.period_metrics(p.start, p.end)["gross"])
        top = dashboard.top_products(p.start, p.end)
        self.assertEqual([t["name"] for t in top], ["Caneca", "Luminária"])
        # lucro gravado nas vendas (spec 056), não o do item: caneca 40 + 12, luminária 10
        self.assertEqual((top[0]["quantity"], top[0]["gross"], top[0]["profit"]), (3, Decimal("130"), Decimal("52")))
        self.assertEqual(top[1]["profit"], Decimal("10"))

    def test_056_C2_venda_com_varios_itens_divide_os_custos_da_venda(self):
        # itens: 2 canecas a 50 (custo 40) e 1 luminária a 50 (custo 30): lucro dos itens 80; a venda pagou taxa,
        # frete e embalagem e ficou com 65. Custos da venda 15 divididos pelo valor: 10 e 5.
        self.venda(date(2026, 11, 3), "150", "65",
                   itens=[(self.caneca, 2, "50", "40"), (self.luminaria, 1, "50", "30")])
        self.venda(date(2026, 11, 9), "50", "18", itens=[(self.luminaria, 1, "50", "30")])
        # não entram: cancelada, excluída e fora do período
        self.venda(date(2026, 11, 6), "50", "20", status="cancelled", itens=[(self.caneca, 1, "50", "20")])
        self.venda(date(2026, 11, 7), "50", "20", deleted=True, itens=[(self.caneca, 1, "50", "20")])
        self.venda(date(2026, 9, 7), "50", "20", itens=[(self.caneca, 1, "50", "20")])
        p = dashboard.period_bounds("mes", None, None, HOJE)
        top = {t["name"]: t for t in dashboard.top_products(p.start, p.end)}
        self.assertEqual((top["Caneca"]["gross"], top["Caneca"]["profit"]), (Decimal("100"), Decimal("50")))
        self.assertEqual((top["Luminária"]["gross"], top["Luminária"]["profit"]), (Decimal("100"), Decimal("33")))
        self.assertEqual(top["Luminária"]["quantity"], 2)
        # a soma dos produtos fecha com o lucro das vendas do período
        self.assertEqual(sum(t["profit"] for t in top.values()), dashboard.period_metrics(p.start, p.end)["profit"])
        # empate no faturamento: ordem pelo nome
        self.assertEqual(list(top), ["Caneca", "Luminária"])


class AtencaoTests(PainelBase):
    def test_045_C4_sem_estoque_a_receber_antigo_e_insumo_zerado_em_uso(self):
        self.venda(HOJE - timedelta(days=16), "80", "20", received=False)
        self.venda(HOJE - timedelta(days=10), "50", "10", received=False)  # recente: não entra
        embalagens = SupplyCategory.objects.get(name="Embalagens")
        caixa = Supply.objects.create(category=embalagens, name="Caixa M")
        SupplyStock.objects.create(supply=caixa, quantity=0)
        ProductSupply.objects.create(product=self.caneca, supply=caixa, quantity=1)
        led = Supply.objects.create(category=SupplyCategory.objects.get(name="Componentes"), name="LED 001")
        SupplyStock.objects.create(supply=led, quantity=0)
        perfil = PrintingProfile.objects.create(product=self.luminaria, weight_g=Decimal("10"))
        PrintingComponent.objects.create(profile=perfil, supply=led, quantity=2)
        parado = Supply.objects.create(category=embalagens, name="Saco sem uso")
        SupplyStock.objects.create(supply=parado, quantity=0)  # zerado mas fora de kit e componente

        a = dashboard.attention(HOJE)
        self.assertEqual(a["out_of_stock"]["count"], 1)
        self.assertEqual([p["name"] for p in a["out_of_stock"]["items"]], ["Luminária"])
        self.assertEqual((a["overdue"]["count"], a["overdue"]["total"]), (1, Decimal("80")))
        self.assertEqual(sorted(s["name"] for s in a["supplies_zero"]["items"]), ["Caixa M", "LED 001"])


class PainelApiTests(PainelBase):
    def setUp(self):
        super().setUp()
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def test_045_C1_api_com_periodo_personalizado_e_situacao_de_hoje(self):
        self.venda(date(2026, 10, 10), "100", "40", channel="shopee", itens=[(self.caneca, 1, "100", "60")])
        r = self.client.get("/api/v1/dashboard/?periodo=personalizado&de=2026-10-01&ate=2026-10-31")
        self.assertEqual(r.status_code, 200, r.content)
        body = r.json()
        self.assertEqual(body["period"]["start"], "2026-10-01")
        self.assertEqual(body["metrics"]["current"]["gross"], "100.00")
        self.assertEqual(body["channels"][0]["label"], "Shopee")
        self.assertEqual(len(body["monthly"]), 12)
        self.assertTrue(body["today"]["has_sales"])
        for key in ("cash_balance", "receivable", "stock_value", "business_result", "realized_profit"):
            self.assertIn(key, body["today"])
        self.assertIn("attention", body)

    def test_entrada_invalida_e_recusada(self):
        hoje = timezone.localdate()
        casos = [
            "periodo=personalizado&de=2026-10-31&ate=2026-10-01",  # de depois de até
            f"periodo=personalizado&de={hoje}&ate={hoje + timedelta(days=1)}",  # futuro
            "periodo=personalizado&de=2020-01-01&ate=2026-01-01",  # mais de 3 anos
            "periodo=personalizado",  # sem datas
            "periodo=semana",  # período desconhecido
        ]
        for query in casos:
            with self.subTest(query):
                self.assertEqual(self.client.get(f"/api/v1/dashboard/?{query}").status_code, 400)

    def test_sem_parametros_e_este_mes(self):
        body = self.client.get("/api/v1/dashboard/").json()
        self.assertEqual(body["period"]["key"], "mes")
        self.assertEqual(body["period"]["end"], str(timezone.localdate()))
        self.assertFalse(body["today"]["has_sales"])
