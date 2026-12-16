"""Spec 044 — data da venda no cadastro e na importação do Mercado Livre, e data do recebimento."""

import uuid
from datetime import date, timedelta
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.utils import timezone
from rest_framework.test import APIClient

from apps.finance.models import CashEntry
from apps.integrations.services.mercado_livre import pedidos
from apps.sales.models import Sale
from apps.sales.services import create_sale, edit_sale, receive_sale
from apps.sales.tests.test_pedidos_ml import PEDIDO, Base, mercado_livre


class DatasBase(Base):
    def setUp(self):
        super().setUp()
        self.api = APIClient()
        self.api.force_authenticate(self.user)
        self.hoje = timezone.localdate()

    def criar(self, **extra):
        return self.api.post("/api/v1/sales/", {
            "idempotency_key": str(uuid.uuid4()), "channel": "direct",
            "items": [{"product_id": str(self.produto.id), "quantity": 1, "unit_price": "30.00"}], **extra,
        }, format="json")

    def venda(self, sold_on=None):
        data = {"idempotency_key": uuid.uuid4(), "channel": "direct",
                "items": [{"product_id": self.produto.id, "quantity": 1, "unit_price": Decimal("30")}]}
        if sold_on:
            data["sold_on"] = sold_on
        return create_sale(data=data, actor=self.user)


class DataNoCadastroTests(DatasBase):
    def test_044_C1_sem_data_fica_hoje_com_data_passada_grava_futura_recusa(self):
        sem = self.criar()
        self.assertEqual(sem.status_code, 201, sem.content)
        self.assertEqual(sem.json()["sold_on"], str(self.hoje))
        ontem = self.criar(sold_on=str(self.hoje - timedelta(days=1)))
        self.assertEqual(ontem.json()["sold_on"], str(self.hoje - timedelta(days=1)))
        futura = self.criar(sold_on=str(self.hoje + timedelta(days=1)))
        self.assertEqual(futura.status_code, 400)
        self.assertIn("A data do pedido não pode ser futura.", futura.content.decode())


class DataNaImportacaoTests(DatasBase):
    def importar(self, data_pedido):
        pedido = {**PEDIDO, "date_created": data_pedido}
        with mercado_livre(pedido):
            pedidos.importar([str(PEDIDO["id"])], actor=self.user)
        return Sale.objects.get(external_id=str(PEDIDO["id"]))

    def test_044_C2_grava_o_dia_do_pedido(self):
        self.assertEqual(self.importar("2026-09-20T10:00:00.000-03:00").sold_on, date(2026, 9, 20))

    def test_044_C2_dia_no_fuso_da_loja_perto_da_meia_noite(self):
        # 01:30 em UTC do dia 15 ainda é 22:30 do dia 14 em São Paulo
        self.assertEqual(self.importar("2026-11-15T01:30:00.000Z").sold_on, date(2026, 11, 14))

    def test_044_C2_outro_fuso_vira_o_dia_da_loja(self):
        # 23:30 do dia 14 em -04:00 já é 00:30 do dia 15 em São Paulo
        self.assertEqual(self.importar("2026-11-14T23:30:00.000-04:00").sold_on, date(2026, 11, 15))

    def test_044_C2_pedido_sem_data_fica_hoje(self):
        self.assertEqual(self.importar("").sold_on, self.hoje)


class DataDoRecebimentoTests(DatasBase):
    def receber(self, venda, **body):
        return self.api.post(f"/api/v1/sales/{venda.id}/receive/", body, format="json")

    def caixa(self, venda):
        return CashEntry.objects.get(sale=venda, description="Recebimento de venda")

    def test_044_C3_recebido_em_grava_o_caixa_com_a_data(self):
        venda = self.venda(sold_on=self.hoje - timedelta(days=5))
        resposta = self.receber(venda, received_on=str(self.hoje - timedelta(days=2)))
        self.assertEqual(resposta.status_code, 200, resposta.content)
        self.assertEqual(self.caixa(venda).occurred_on, self.hoje - timedelta(days=2))

    def test_044_C3_sem_data_e_hoje(self):
        venda = self.venda()
        self.assertEqual(self.receber(venda).status_code, 200)
        self.assertEqual(self.caixa(venda).occurred_on, self.hoje)

    def test_044_C3_recusa_futura_e_antes_da_venda(self):
        venda = self.venda(sold_on=self.hoje - timedelta(days=3))
        futura = self.receber(venda, received_on=str(self.hoje + timedelta(days=1)))
        self.assertEqual(futura.status_code, 400)
        self.assertIn("O recebimento não pode ter data futura.", futura.content.decode())
        antes = self.receber(venda, received_on=str(self.hoje - timedelta(days=4)))
        self.assertEqual(antes.status_code, 400)
        self.assertIn("O recebimento não pode ser antes da data do pedido.", antes.content.decode())
        venda.refresh_from_db()
        self.assertIsNone(venda.received_at)
        self.assertFalse(CashEntry.objects.filter(sale=venda).exists())


class CorrecaoDepoisDoRecebimentoTests(DatasBase):
    def test_044_C4_data_da_venda_depois_do_recebimento_e_recusada(self):
        venda = self.venda(sold_on=self.hoje - timedelta(days=10))
        receive_sale(sale_id=venda.id, actor=self.user, received_on=self.hoje - timedelta(days=5))
        venda.refresh_from_db()

        def corrigir(dia):
            venda.refresh_from_db()
            return edit_sale(sale_id=venda.id, actor=self.user, data={
                "request_key": uuid.uuid4(), "expected_updated_at": venda.updated_at, "sold_on": dia,
            })

        with self.assertRaises(ValidationError):
            corrigir(self.hoje - timedelta(days=4))
        # no próprio dia do recebimento, ou antes, pode
        self.assertEqual(corrigir(self.hoje - timedelta(days=5)).sold_on, self.hoje - timedelta(days=5))
        self.assertEqual(corrigir(self.hoje - timedelta(days=8)).sold_on, self.hoje - timedelta(days=8))
