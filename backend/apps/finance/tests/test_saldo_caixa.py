"""Spec 066 — saldo na tela do Caixa: o mesmo número da Visão geral, mais o que entrou e saiu no mês."""

from datetime import date
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.finance.models import CashCategory, CashEntry

HOJE = date(2026, 12, 16)


class CashBalanceTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_superuser("saldo-066")
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.category = CashCategory.objects.create(name="Geral 066", direction="both")

    def entry(self, direction, amount, on):
        CashEntry.objects.create(
            direction=direction, amount=Decimal(amount), occurred_on=on, description="teste 066",
            category=self.category, actor=self.user,
        )

    def balance(self):
        with mock.patch("apps.finance.services.timezone.localdate", return_value=HOJE):
            response = self.client.get("/api/v1/cash/balance/")
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()

    def test_066_C1_saldo_igual_ao_da_visao_geral(self):
        self.entry("in", "500.00", date(2026, 10, 2))
        self.entry("out", "120.40", date(2026, 11, 30))
        self.entry("out", "30.10", date(2026, 12, 1))
        body = self.balance()
        self.assertEqual((body["balance"], body["in_total"], body["out_total"]), ("349.50", "500.00", "150.50"))
        self.assertEqual(body["balance"], self.client.get("/api/v1/dashboard/").json()["today"]["cash_balance"])

    def test_066_C2_o_mes_conta_pela_data_do_lancamento(self):
        self.entry("in", "70.00", date(2026, 11, 30))
        self.entry("in", "80.00", date(2026, 12, 1))
        self.entry("out", "15.25", date(2026, 12, 16))
        body = self.balance()
        self.assertEqual((body["month"], body["month_in"], body["month_out"]), ("2026-12", "80.00", "15.25"))

    def test_saldo_negativo(self):
        self.entry("out", "10.00", date(2026, 12, 3))
        self.assertEqual(self.balance()["balance"], "-10.00")

    def test_066_C3_sem_lancamento_mostra_zero(self):
        body = self.balance()
        self.assertEqual({body[key] for key in ("balance", "in_total", "out_total", "month_in", "month_out")}, {"0.00"})

    def test_066_C3_sem_permissao_recusa(self):
        self.client.force_authenticate(get_user_model().objects.create_user("sem-acesso-066"))
        self.assertEqual(self.client.get("/api/v1/cash/balance/").status_code, 403)
