"""Balanço da Shopee e o recebimento dos pedidos (spec 067). Arquivos sintéticos."""

import io
from datetime import date
from decimal import Decimal as D

import openpyxl
from django.contrib.auth import get_user_model
from django.db.models import Sum

from apps.finance.models import CashCategory, CashEntry
from apps.marketplaces.models import AdsCredit, OrderPayment
from apps.marketplaces.tests.base import ShopTest, order, orders_xlsx, statement_csv
from apps.sales.models import Sale
from apps.sales.services import cancel_sale, receive_sale, undo_receipt

COLUMNS = ["Data", "Tipo de transação", "Descrição", "ID do pedido", "Direção do dinheiro", "Valor", "Status",
           "Balança após as transações", "Valor a Ser Ajustado"]


def income(when, order_id, value):
    return [when, "Renda do pedido", f"Renda do pedido  #{order_id}", order_id, "Entrada", value]


def recharge(when, value):
    return [when, "Saldo da Carteira - Pagamento", "Recarga por compra de ADS", "-", "Saída", -value]


def balance_xlsx(*rows, start="2026-11-01", end="2026-12-16", header=COLUMNS, total_in=None):
    book = openpyxl.Workbook()
    sheet = book.active
    sheet.title = "Transaction Report"
    entries = sum(r[5] for r in rows if r[5] > 0)
    exits = sum(r[5] for r in rows if r[5] < 0)
    for line in (
        ["Relatório"], [], ["Informações da conta"], ["Nome de usuário (vendedor)", "loja_segredo"], ["De", start],
        ["Para", end], [], ["Resumo", None, None, None, "$", "Moeda", "Número de transações"],
        ["Entrada total de dinheiro", "", "", "", entries if total_in is None else total_in,
         "BRL", 7],
        ["Saída total de dinheiro", "", "", "", exits, "BRL", 7], [], ["Detalhes da transação"], [], header,
        *([*row, "Transação completa", 100.0, 0.0] for row in rows),
    ):
        sheet.append(line)
    output = io.BytesIO()
    book.save(output)
    return output.getvalue()


def cash():
    total = dict(CashEntry.objects.values_list("direction").annotate(Sum("amount")))
    return total.get("in", D(0)) - total.get("out", D(0))


class BalanceTest(ShopTest):
    URL = "/api/v1/marketplace/payments/"

    def payments(self):
        response = self.client.get(self.URL)
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()

    def settle(self, *rows):
        response = self.client.post(self.URL, {"payments": [
            {"sale": row["sale"], "action": row["action"]} for row in rows
        ]}, format="json")
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()


class FileTests(BalanceTest):
    def test_enviar_so_guarda_e_repetir_nao_duplica(self):
        self.sale(self.lamp, "100.31", reference="PEDIDO1")
        before = self.footprint()
        content = balance_xlsx(income("2026-11-20 10:00:00", "PEDIDO1", 99.82), recharge("2026-11-21 08:00:00", 50))
        first = self.imported(content)
        self.assertEqual((first["paid"], first["new"], first["recharged"]), ("99.82", 2, "50.00"))
        self.assertEqual(self.imported(content)["new"], 0)
        self.assertEqual(self.footprint(), before)
        self.assertEqual(OrderPayment.objects.count(), 1)

    def test_resumo_que_nao_bate_e_recusado(self):
        response = self.upload(balance_xlsx(income("2026-11-20 10:00:00", "PEDIDO1", 99.82), total_in=200))
        self.assertEqual(response.status_code, 400)
        self.assertIn("não bate", response.content.decode())
        self.assertFalse(OrderPayment.objects.exists())

    def test_coluna_que_falta_e_recusada(self):
        header = [name if name != "ID do pedido" else "Outra" for name in COLUMNS]
        response = self.upload(balance_xlsx(income("2026-11-20 10:00:00", "PEDIDO1", 10), header=header))
        self.assertEqual(response.status_code, 400)
        self.assertIn("ID do pedido", response.content.decode())

    def test_nome_de_usuario_nao_sai_do_arquivo(self):
        response = self.upload(balance_xlsx(income("2026-11-20 10:00:00", "PEDIDO1", 10)))
        self.assertNotIn("segredo", response.content.decode())

    def test_recarga_do_extrato_e_do_balanco_conta_uma_vez(self):
        CashCategory.objects.create(name="SHOPEE ADS", direction="out")
        self.imported(statement_csv("01/11/2026", "30/11/2026", ("21/11/2026", "Crédito de recarga", "50.00")))
        self.imported(balance_xlsx(recharge("2026-11-21 08:00:00", 50), recharge("2026-11-21 09:00:00", 50)))
        self.assertEqual(AdsCredit.objects.filter(kind="recharge").count(), 2)

    def test_linha_desconhecida_sem_pedido_e_avisada(self):
        row = ["2026-11-21 08:00:00", "Tipo novo", "Coisa nova", "-", "Entrada", 5]
        self.assertIn("Tipo novo", self.imported(balance_xlsx(row))["problems"][0])


class SettleTests(BalanceTest):
    def test_pago_vira_recebido_com_data_e_valor_do_pagamento(self):
        sale = self.sale(self.lamp, "100.31", reference="PEDIDO1")
        self.imported(balance_xlsx(income("2026-11-20 23:30:00", "PEDIDO1", 99.82)))
        [row] = self.payments()["receive"]
        self.assertEqual((row["paid"], row["difference"], row["paid_on"]), ("99.82", "-0.49", "2026-11-20"))
        self.assertEqual(self.settle(row), {"applied": 1, "failed": []})
        sale.refresh_from_db()
        self.assertEqual((sale.net, sale.platform_fee, sale.received_on), (D("99.82"), D("0.49"), date(2026, 11, 20)))
        self.assertEqual(sale.profit, D("79.82"))
        entry = CashEntry.objects.get()
        self.assertEqual((entry.amount, entry.occurred_on), (D("99.82"), date(2026, 11, 20)))
        self.assertEqual(self.payments()["receive"], [])
        self.assertEqual(self.payments()["settled"], 1)

    def test_ja_recebido_e_corrigido_sem_repetir(self):
        sale = self.sale(self.lamp, "100.31", reference="PEDIDO1")
        receive_sale(sale_id=sale.pk, actor=self.user, received_on=date(2026, 11, 13))
        self.imported(balance_xlsx(income("2026-12-02 10:00:00", "PEDIDO1", 99.82)))
        [row] = self.payments()["fix"]
        self.settle(row)
        self.settle(row)
        sale.refresh_from_db()
        self.assertEqual((sale.received_on, sale.net, cash()), (date(2026, 12, 2), D("99.82"), D("99.82")))
        self.assertEqual(set(CashEntry.objects.values_list("occurred_on", flat=True)), {date(2026, 12, 2)})
        revision = sale.revisions.get()
        self.assertEqual((revision.before["received_on"], revision.before["net"]), ("2026-11-13", "100.31"))

    def test_recebido_sem_pagamento_volta_para_a_receber(self):
        sale = self.sale(self.lamp, "59.42", reference="PEDIDO1")
        receive_sale(sale_id=sale.pk, actor=self.user, received_on=date(2026, 12, 14))
        self.imported(balance_xlsx(income("2026-11-20 10:00:00", "OUTRO11", 10)))
        data = self.payments()
        [row] = data["reopen"]
        self.assertEqual(data["unknown"][0]["order_id"], "OUTRO11")
        self.settle(row)
        sale.refresh_from_db()
        self.assertIsNone(sale.received_at)
        self.assertIsNone(sale.received_on)
        self.assertEqual(cash(), 0)
        self.assertEqual(self.payments()["reopen"], [])

    def test_fora_do_periodo_coberto_nao_propoe_voltar(self):
        early = self.sale(self.lamp, "50", reference="ANTIGO1", sold_on=date(2026, 10, 20))
        late = self.sale(self.lamp, "50", reference="NOVO111", sold_on=date(2026, 12, 1))
        receive_sale(sale_id=early.pk, actor=self.user, received_on=date(2026, 11, 5))
        receive_sale(sale_id=late.pk, actor=self.user, received_on=date(2026, 12, 12))
        self.imported(balance_xlsx(income("2026-11-20 10:00:00", "OUTRO11", 10), end="2026-12-10"))
        self.assertEqual(self.payments()["reopen"], [])

    def test_recarga_retida_que_nao_existiu_e_zerada(self):
        sale = self.sale(self.lamp, "115.13", reference="PEDIDO1", ads_withheld=D("5.13"))
        self.imported(balance_xlsx(income("2026-11-20 10:00:00", "PEDIDO1", 114.64)))
        self.settle(*self.payments()["receive"])
        sale.refresh_from_db()
        self.assertEqual((sale.net, sale.ads_withheld, sale.platform_fee), (D("114.64"), D(0), D("0.49")))

    def test_recarga_que_o_extrato_nao_mostra_e_zerada_mesmo_com_o_valor_certo(self):
        rows = order("PEDIDO1", ("Anúncio", "", "100", 1), commission="20", **{"Hora completa do pedido": "2026-11-19 10:00"})
        self.imported(orders_xlsx(rows))
        self.link("Anúncio", self.lamp)
        sale = self.applied(PEDIDO1="create").get()
        Sale.objects.filter(pk=sale.pk).update(net=D("79.51"), ads_withheld=D("0.49"))
        receive_sale(sale_id=sale.pk, actor=self.user, received_on=date(2026, 11, 20))
        self.imported(balance_xlsx(income("2026-11-20 10:00:00", "PEDIDO1", 79.51)))
        self.assertEqual(self.payments()["settled"], 1)
        self.imported(statement_csv("01/11/2026", "30/11/2026", ("21/11/2026", "Crédito de recarga", "50.00")))
        self.settle(*self.payments()["fix"])
        sale.refresh_from_db()
        self.assertEqual((sale.ads_withheld, sale.platform_fee, sale.net, cash()), (D(0), D("20.49"), D("79.51"), D("79.51")))

    def test_varias_linhas_do_pedido_somam(self):
        self.sale(self.lamp, "100", reference="PEDIDO1")
        refund = ["2026-11-25 10:00:00", "Ajuste", "Desconto", "PEDIDO1", "Saída", -10]
        self.imported(balance_xlsx(income("2026-11-20 10:00:00", "PEDIDO1", 100), refund))
        [row] = self.payments()["receive"]
        self.assertEqual((row["paid"], row["paid_on"]), ("90.00", "2026-11-20"))

    def test_pago_acima_do_pedido_so_avisa(self):
        sale = self.sale(self.lamp, "50", reference="PEDIDO1")
        self.imported(balance_xlsx(income("2026-11-20 10:00:00", "PEDIDO1", 60)))
        data = self.payments()
        self.assertEqual((data["receive"], len(data["problems"])), ([], 1))
        self.assertEqual(len(self.settle({"sale": str(sale.pk), "action": "receive"})["failed"]), 1)
        self.assertEqual(cash(), 0)

    def test_tela_desatualizada_recusa_so_aquele(self):
        sale = self.sale(self.lamp, "50", reference="PEDIDO1")
        other = self.sale(self.doll, "40", reference="PEDIDO2")
        self.imported(balance_xlsx(income("2026-11-20 10:00:00", "PEDIDO1", 50), income("2026-11-20 10:00:01", "PEDIDO2", 40)))
        result = self.settle({"sale": str(sale.pk), "action": "reopen"}, {"sale": str(other.pk), "action": "receive"})
        self.assertEqual((result["applied"], result["failed"][0]["order_id"]), (1, "PEDIDO1"))

    def test_pedido_importado_e_pago_no_mesmo_envio(self):
        self.imported(orders_xlsx(order("PEDIDO1", ("Anúncio", "", "100", 1), commission="20")))
        self.link("Anúncio", self.lamp)
        self.imported(balance_xlsx(income("2026-11-20 10:00:00", "PEDIDO1", 79.51)))
        self.assertEqual(self.payments()["unknown"][0]["reason"], "pending")
        self.applied(PEDIDO1="create")
        self.settle(*self.payments()["receive"])
        self.assertEqual(Sale.objects.get().net, D("79.51"))

    def test_sem_permissao(self):
        self.client.force_authenticate(get_user_model().objects.create_user("sem"))
        self.assertEqual(self.client.get(self.URL).status_code, 403)
        sale = self.sale(self.lamp, "50", reference="PEDIDO1", received=True)
        body = {"payments": [{"sale": str(sale.pk), "action": "reopen"}]}
        self.assertEqual(self.client.post(self.URL, body, format="json").status_code, 403)
        self.assertEqual(self.client.post(f"/api/v1/sales/{sale.pk}/undo-receive/").status_code, 403)


class UndoTests(ShopTest):
    def test_receber_desfazer_receber_e_cancelar(self):
        sale = self.sale(self.lamp, "50", reference="PEDIDO1")
        receive_sale(sale_id=sale.pk, actor=self.user, received_on=date(2026, 11, 15))
        response = self.client.post(f"/api/v1/sales/{sale.pk}/undo-receive/")
        self.assertEqual((response.status_code, response.json()["received_on"], cash()), (200, None, 0))
        undo_receipt(sale_id=sale.pk, actor=self.user)
        self.assertEqual(CashEntry.objects.count(), 2)
        receive_sale(sale_id=sale.pk, actor=self.user, received_on=date(2026, 11, 22))
        sale.refresh_from_db()
        self.assertEqual((sale.received_on, cash()), (date(2026, 11, 22), D(50)))
        cancel_sale(sale_id=sale.pk, actor=self.user)
        self.assertEqual(cash(), 0)


class ReceivablesTests(ShopTest):
    URL = "/api/v1/sales/receivables/"

    def test_totais_meses_e_filtros(self):
        paid = self.sale(self.lamp, "100", reference="PAGO111", sold_on=date(2026, 11, 28))
        receive_sale(sale_id=paid.pk, actor=self.user, received_on=date(2026, 12, 5))
        self.sale(self.lamp, "40", reference="ABERTO1", sold_on=date(2026, 12, 1))
        gone = self.sale(self.doll, "30", reference="CANCEL1", sold_on=date(2026, 12, 1))
        cancel_sale(sale_id=gone.pk, actor=self.user)
        data = self.client.get(self.URL).json()
        self.assertEqual((data["received"], data["pending"], data["total"]), ("100.00", "40.00", "140.00"))
        self.assertEqual((data["pending_count"], data["came_in"], data["came_in_month"]), (1, "100.00", "2026-12"))
        self.assertEqual(data["stages"], [{"stage": "other", "count": 1, "total": "40.00"}])
        months = {row["month"]: row for row in data["monthly"]}
        self.assertEqual((months["2026-11"]["received"], months["2026-12"]["pending"]), ("100.00", "40.00"))
        self.assertEqual((months["2026-11"]["came_in"], months["2026-12"]["came_in"]), ("0.00", "100.00"))
        november = self.client.get(self.URL, {"month": "2026-11"}).json()
        self.assertEqual((november["received"], november["pending"], november["came_in"]), ("100.00", "0.00", "0.00"))
        self.assertEqual(self.client.get(self.URL, {"channel": "direct"}).json()["total"], "0.00")
        self.assertEqual(self.client.get(self.URL, {"month": "2026-13"}).status_code, 400)
        self.assertEqual(data["months"], ["2026-12", "2026-11"])
