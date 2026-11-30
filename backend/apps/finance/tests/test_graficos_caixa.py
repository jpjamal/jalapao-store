"""Spec 053-C3 — gráficos do Caixa: entradas e saídas por mês (12 meses) e saídas por categoria no período."""

from datetime import date
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.finance.models import CashCategory, CashEntry

HOJE = date(2026, 11, 29)


class GraficosCaixaTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_superuser("graficos-053")
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.aluguel = CashCategory.objects.create(name="Aluguel 053", direction="out")
        self.frete = CashCategory.objects.create(name="Frete 053", direction="out")
        self.venda = CashCategory.objects.create(name="Venda 053", direction="in")
        self.a_classificar = CashCategory.objects.get(system_key="unclassified")

    def entry(self, direction, amount, on, category):
        return CashEntry.objects.create(
            direction=direction, amount=Decimal(amount), occurred_on=on, description="teste 053",
            category=category, actor=self.user,
        )

    def charts(self, query=""):
        with mock.patch("apps.finance.services.timezone.localdate", return_value=HOJE):
            response = self.client.get(f"/api/v1/cash/charts/{query}")
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()

    def test_053_C3_doze_meses_com_meses_vazios_em_zero(self):
        self.entry("in", "100.00", date(2026, 11, 3), self.venda)
        self.entry("out", "30.00", date(2026, 11, 10), self.aluguel)
        self.entry("out", "15.50", date(2026, 9, 1), self.frete)
        self.entry("in", "999.00", date(2025, 11, 30), self.venda)  # fora dos 12 meses
        monthly = self.charts()["monthly"]
        self.assertEqual(len(monthly), 12)
        self.assertEqual(monthly[0]["month"], "2025-12")
        self.assertEqual(monthly[-1], {
            "month": "2026-11", "in_total": "100.00", "out_total": "30.00", "balance": "70.00", "partial": True,
        })
        setembro = next(m for m in monthly if m["month"] == "2026-09")
        self.assertEqual((setembro["in_total"], setembro["out_total"], setembro["balance"]), ("0.00", "15.50", "-15.50"))
        outubro = next(m for m in monthly if m["month"] == "2026-10")
        self.assertEqual((outubro["in_total"], outubro["out_total"], outubro["balance"]), ("0.00", "0.00", "0.00"))

    def test_053_C3_saidas_por_categoria_no_periodo_maior_primeiro_a_classificar_por_ultimo(self):
        self.entry("out", "30.00", date(2026, 11, 10), self.aluguel)
        self.entry("out", "50.00", date(2026, 11, 12), self.frete)
        self.entry("out", "80.00", date(2026, 11, 13), self.a_classificar)
        self.entry("out", "500.00", date(2026, 10, 1), self.aluguel)  # fora do período
        self.entry("in", "100.00", date(2026, 11, 3), self.venda)  # entrada não conta
        rows = self.charts("?date_from=2026-11-01&date_to=2026-11-30")["outflow_by_category"]
        self.assertEqual([r["category_name"] for r in rows], ["Frete 053", "Aluguel 053", "A classificar"])
        self.assertEqual([r["total"] for r in rows], ["50.00", "30.00", "80.00"])
        self.assertTrue(rows[-1]["is_unclassified"])

    def test_053_C3_totais_batem_com_a_lista_filtrada(self):
        self.entry("out", "30.00", date(2026, 11, 10), self.aluguel)
        self.entry("out", "20.00", date(2026, 11, 20), self.aluguel)
        self.entry("out", "7.25", date(2026, 11, 21), self.frete)
        query = "?date_from=2026-11-01&date_to=2026-11-30"
        rows = self.charts(query)["outflow_by_category"]
        listed = self.client.get(f"/api/v1/cash/{query}&direction=out").json()["results"]
        self.assertEqual(sum(Decimal(r["total"]) for r in rows), sum(Decimal(e["amount"]) for e in listed))
        novembro = self.charts()["monthly"][-1]
        self.assertEqual(Decimal(novembro["out_total"]), Decimal("57.25"))

    def test_053_C3_exige_permissao_de_ver_o_caixa(self):
        outro = get_user_model().objects.create_user("sem-caixa-053")
        self.client.force_authenticate(outro)
        self.assertEqual(self.client.get("/api/v1/cash/charts/").status_code, 403)
