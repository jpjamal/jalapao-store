"""Extrato do crédito de Ads (spec 063, C19 a C22)."""

from datetime import date
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission

from apps.finance.models import CashCategory, CashEntry
from apps.marketplaces.models import AdsCredit, ImportBatch
from apps.marketplaces.tests.base import ShopTest, ads_csv, order, orders_xlsx, statement_csv

PAID, AUTO, FREE = "Crédito de Recarga", "Recarga Automática (Comissão)", "Free Ads Credit"
SHOP_AD, OWN_AD = "Deduction for Product Ad (Auto Bidding - GMV Max)", "Anúncios de Seleção Automática de Produto"
URL = "/api/v1/marketplace/recharges/"


class StatementTest(ShopTest):
    """Loja cuja primeira venda da Shopee é de 10/11/2026."""

    def setUp(self):
        super().setUp()
        self.sale(self.lamp, "50.00", reference="261110AAA")
        self.category = CashCategory.objects.create(name="Recarga Shopee Ads", direction="out")

    def statement(self, *rows, start="01/11/2026", end="16/12/2026", **extra):
        return self.imported(statement_csv(start, end, *rows, **extra))

    def choose_category(self):
        self.imported(ads_csv("general", "10/11/2026", "15/12/2026", ("10001", "Luminária", "30.00"), shop="70.00"))
        response = self.client.patch(
            "/api/v1/marketplace/settings/", {"ads_category": str(self.category.pk)}, format="json"
        )
        self.assertEqual(response.status_code, 200, response.content)

    def cash(self, day, value, direction="out"):
        return CashEntry.objects.create(
            direction=direction, amount=Decimal(value), description="Recarga", occurred_on=day, actor=self.user,
            category=self.category,
        )

    def recharges(self):
        response = self.client.get(URL)
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()

    def missing(self):
        return [(row["day"], row["amount"]) for row in self.recharges()["missing"]]

    def launch(self, rows):
        return self.client.post(URL, {"recharges": [row["id"] for row in rows]}, format="json")


class ReadingTest(StatementTest):
    def test_c19_reconhece_e_resume(self):
        summary = self.statement(
            ("12/11/2026", PAID, "50.00"), ("12/11/2026", AUTO, "3.60"), ("11/11/2026", FREE, "26.00"),
            ("11/11/2026", SHOP_AD, "-4.00"), ("11/11/2026", OWN_AD, "-1.50"),
        )
        self.assertEqual(ImportBatch.objects.get().kind, "statement")
        self.assertEqual(
            (summary["recharged"], summary["automatic"], summary["free"], summary["spend"], summary["new"]),
            ("50.00", "3.60", "26.00", "5.50", 3),
        )

    def test_c19_reenvio_e_dias_repetidos_nao_duplicam(self):
        first = [("12/11/2026", PAID, "50.00"), ("12/11/2026", PAID, "50.00")]
        self.statement(*first, end="12/11/2026")
        self.assertEqual(self.statement(*first, end="12/11/2026")["new"], 0)
        self.assertEqual(self.statement(("13/11/2026", PAID, "50.00"), *first)["new"], 1)
        self.assertEqual(AdsCredit.objects.count(), 3)

    def test_c19_dia_em_andamento_completa_depois(self):
        self.statement(("16/12/2026", PAID, "50.00"))
        self.statement(("16/12/2026", PAID, "50.00"), ("16/12/2026", PAID, "50.00"))
        self.statement(("16/12/2026", PAID, "50.00"))  # arquivo antigo não apaga
        self.assertEqual(AdsCredit.objects.count(), 2)

    def test_c19_usuario_da_loja_nao_e_guardado(self):
        self.statement(("12/11/2026", PAID, "50.00"))
        kept = str(list(ImportBatch.objects.values())) + str(list(AdsCredit.objects.values()))
        self.assertNotIn("segredo", kept)

    def test_c19_linha_desconhecida_avisa_e_nao_entra(self):
        summary = self.statement(("12/11/2026", "Ajuste Manual", "9.00"), ("12/11/2026", PAID, "-50.00"))
        self.assertEqual(AdsCredit.objects.count(), 0)
        self.assertEqual(len(summary["problems"]), 2)
        self.assertIn("Ajuste Manual", summary["problems"][0])

    def test_c19_linha_zerada_nao_atrapalha(self):
        self.statement(("12/11/2026", AUTO, "0.00"), ("12/11/2026", PAID, "50.00"))
        self.assertEqual(AdsCredit.objects.count(), 1)

    def test_c19_arquivo_de_outra_loja_ou_estragado_e_recusado(self):
        self.statement(("12/11/2026", PAID, "50.00"))
        good = statement_csv("01/11/2026", "16/12/2026", ("12/11/2026", PAID, "50.00"), ("11/11/2026", OWN_AD, "-1.00"))
        bad = {
            "outra loja": statement_csv("01/11/2026", "16/12/2026", ("12/11/2026", PAID, "50.00"), shop_id="222"),
            "linha faltando": good.replace(b"1,12/11/2026", b"7,12/11/2026"),
            "valor ilegível": good.replace(b"50.00", b"cinco"),
            "fora do período": good.replace(b"11/11/2026", b"11/10/2026"),
            "período ilegível": good.replace(b" -- ", b" ate "),
        }
        before = ImportBatch.objects.count(), AdsCredit.objects.count()
        for name, content in bad.items():
            with self.subTest(name):
                self.assertEqual(self.upload(content).status_code, 400)
        self.assertEqual((ImportBatch.objects.count(), AdsCredit.objects.count()), before)

    def test_c20_o_que_vem_antes_da_primeira_venda_fica_fora(self):
        summary = self.statement(
            ("10/11/2026", PAID, "50.00"), ("09/11/2026", PAID, "30.00"), ("09/11/2026", OWN_AD, "-8.00"),
            ("10/11/2026", OWN_AD, "-2.00"),
        )
        self.assertEqual(
            (summary["recharged"], summary["spend"], summary["before_start"], summary["start"]),
            ("50.00", "2.00", 2, "2026-11-10"),
        )
        self.assertEqual(AdsCredit.objects.get().day, date(2026, 11, 10))

    def test_c20_extrato_todo_anterior_nao_entra(self):
        summary = self.statement(("05/11/2026", PAID, "30.00"), end="09/11/2026")
        self.assertEqual((summary["result"], AdsCredit.objects.count()), ("before_start", 0))

    def test_enviar_nao_mexe_em_venda_estoque_nem_caixa(self):
        before = self.footprint()
        self.statement(("12/11/2026", PAID, "50.00"))
        self.assertEqual(self.footprint(), before)


class CashTest(StatementTest):
    def test_c21_acha_no_caixa_e_mostra_so_o_que_falta(self):
        self.choose_category()
        self.cash(date(2026, 11, 12), "50.00")
        self.cash(date(2026, 11, 21), "50.00")  # lançada um dia depois
        self.statement(
            ("12/11/2026", PAID, "50.00"), ("15/11/2026", PAID, "50.00"), ("20/11/2026", PAID, "50.00"),
            ("15/11/2026", AUTO, "2.00"), ("15/11/2026", FREE, "26.00"),
        )
        self.assertEqual(self.missing(), [("2026-11-15", "50.00")])
        self.assertEqual(self.recharges()["found"], 2)

    def test_c21_duas_iguais_no_dia_pedem_dois_lancamentos(self):
        self.choose_category()
        self.cash(date(2026, 11, 12), "50.00")
        self.statement(("12/11/2026", PAID, "50.00"), ("12/11/2026", PAID, "50.00"))
        self.assertEqual(self.missing(), [("2026-11-12", "50.00")])

    def test_c21_o_dia_certo_vence_o_vizinho(self):
        self.choose_category()
        self.cash(date(2026, 11, 13), "50.00")
        self.statement(("12/11/2026", PAID, "50.00"), ("13/11/2026", PAID, "50.00"))
        self.assertEqual(self.missing(), [("2026-11-12", "50.00")])

    def test_c21_recargas_vizinhas_lancadas_com_atraso_nao_parecem_faltar(self):
        self.choose_category()
        self.cash(date(2026, 11, 14), "50.00")
        self.cash(date(2026, 11, 17), "50.00")
        self.statement(("12/11/2026", PAID, "50.00"), ("15/11/2026", PAID, "50.00"))
        self.assertEqual((self.missing(), self.recharges()["found"]), ([], 2))

    def test_c21_lanca_uma_vez_so(self):
        self.choose_category()
        self.statement(("12/11/2026", PAID, "50.00"), ("15/11/2026", PAID, "30.00"))
        rows = self.recharges()["missing"]
        response = self.launch(rows[:1])
        self.assertEqual((response.status_code, response.json()["created"]), (200, 1), response.content)
        self.assertEqual(self.launch(rows[:1]).json()["created"], 0)
        entry = CashEntry.objects.get(category=self.category)
        self.assertEqual(
            (entry.direction, entry.amount, entry.occurred_on, entry.actor),
            ("out", Decimal("50.00"), date(2026, 11, 12), self.user),
        )
        self.assertEqual(self.missing(), [("2026-11-15", "30.00")])

    def test_c20_lancamento_sem_par_so_e_informado(self):
        self.choose_category()
        self.cash(date(2026, 11, 10), "50.00")
        self.statement(("12/12/2026", PAID, "50.00"))
        data = self.recharges()
        self.assertEqual([(row["day"], row["amount"]) for row in data["extra"]], [("2026-11-10", "50.00")])
        self.assertEqual(CashEntry.objects.count(), 1)

    def test_c21_sem_categoria_nao_lanca(self):
        self.statement(("12/11/2026", PAID, "50.00"))
        data = self.recharges()
        self.assertEqual((data["configured"], len(data["missing"])), (False, 1))
        self.assertEqual(self.launch(data["missing"]).status_code, 400)
        self.assertEqual(CashEntry.objects.count(), 0)

    def test_c21_exige_permissao_do_caixa(self):
        self.choose_category()
        self.statement(("12/11/2026", PAID, "50.00"))
        rows = self.recharges()["missing"]
        viewer = get_user_model().objects.create_user("so-ve")
        viewer.user_permissions.set(Permission.objects.filter(
            codename__in=["view_sale", "view_marketplaceorder", "view_cashentry"]
        ))
        self.client.force_authenticate(viewer)
        self.assertEqual(self.client.get(URL).status_code, 200)
        self.assertEqual(self.launch(rows).status_code, 403)
        self.assertEqual(CashEntry.objects.count(), 0)

    def test_lancar_nao_muda_o_resultado_do_negocio(self):
        from apps.finance.services import business_result

        self.choose_category()
        self.statement(("12/11/2026", PAID, "50.00"))
        before = business_result(Decimal(0))
        self.launch(self.recharges()["missing"])
        self.assertEqual(business_result(Decimal(0)), before)


class CreditTest(StatementTest):
    def credit(self):
        return self.client.get("/api/v1/marketplace/performance/?periodo=mes").json()["credit"]

    def test_credito_sai_do_extrato_quando_ele_cobre_o_periodo(self):
        self.choose_category()  # 100,00 de gasto
        self.cash(date(2026, 11, 10), "500.00")  # não é do extrato
        self.statement(
            ("12/11/2026", PAID, "80.00"), ("12/11/2026", AUTO, "3.00"), ("12/11/2026", FREE, "26.00"),
            ("09/11/2026", PAID, "70.00"),
        )
        credit = self.credit()
        self.assertEqual(
            (credit["recharged"], credit["withheld"], credit["free"], credit["spent"], credit["balance"]),
            ("80.00", "3.00", "26.00", "100.00", "9.00"),
        )
        self.assertEqual(credit["until"], "2026-12-16")

    def test_extrato_com_buraco_nao_e_usado_no_credito(self):
        self.choose_category()
        self.cash(date(2026, 11, 12), "50.00")
        self.statement(("13/12/2026", PAID, "80.00"), start="01/12/2026")
        credit = self.credit()
        self.assertEqual((credit["recharged"], credit["until"], credit["balance"]), ("50.00", None, "-50.00"))


class HintTest(StatementTest):
    """Pedido de 100,00 com 3,00 a mais que a venda: só é recarga se o extrato mostrar."""

    def hint(self, *rows, completed="2026-11-20 10:00", **extra):
        self.sale(self.lamp, "97.00", reference="261112BBB")
        self.imported(orders_xlsx(order(
            "261112BBB", ("Luminária", "", "100.00", 1), created="2026-11-12 09:00",
            **{"Hora completa do pedido": completed},
        )))
        if rows:
            self.statement(*rows, **extra)
        return self.cases()["261112BBB"]["hint"]

    def test_c22_com_recarga_no_dia_seguinte_sugere(self):
        self.assertEqual(self.hint(("21/11/2026", AUTO, "5.10")), "ads")

    def test_c22_sem_recarga_automatica_nao_sugere(self):
        self.assertIsNone(self.hint(("12/11/2026", AUTO, "5.10"), ("21/11/2026", PAID, "50.00")))

    def test_c22_recarga_menor_que_a_do_pedido_nao_explica(self):
        self.assertIsNone(self.hint(("21/11/2026", AUTO, "1.00")))

    def test_c22_pedido_nao_concluido_nao_sugere(self):
        self.assertIsNone(self.hint(("21/11/2026", AUTO, "5.10"), completed=""))

    def test_c22_sem_extrato_do_dia_vale_a_suposicao(self):
        self.assertEqual(self.hint(("12/11/2026", PAID, "50.00"), end="20/11/2026"), "ads")

    def test_sem_extrato_vale_a_suposicao(self):
        self.assertEqual(self.hint(), "ads")


class FreeCreditResultTest(StatementTest):
    """073-C1 a C3: o crédito grátis da Shopee abate o gasto com Ads no Resultado do negócio."""

    def parts(self):
        today = self.client.get("/api/v1/dashboard/").json()["today"]
        return {key: Decimal(value) for key, value in today["result_parts"].items()}, Decimal(today["business_result"])

    def test_073_c1_bonus_abate_o_gasto(self):
        self.choose_category()  # 100,00 de gasto
        before, result = self.parts()
        self.assertEqual((before["ads"], before["ads_free"]), (Decimal("100.00"), Decimal(0)))
        self.statement(("12/11/2026", PAID, "80.00"), ("11/11/2026", FREE, "26.00"))
        found, after = self.parts()
        self.assertEqual((found["ads"], found["ads_free"]), (Decimal("100.00"), Decimal("26.00")))
        self.assertEqual(after, result + Decimal("26.00"))

    def test_073_c2_bonus_nunca_passa_do_gasto(self):
        self.choose_category()
        self.statement(("11/11/2026", FREE, "130.00"))
        found, _ = self.parts()
        self.assertEqual(found["ads_free"], Decimal("100.00"))

    def test_073_c3_sem_categoria_ou_antes_da_data_inicial_nao_abate(self):
        self.statement(("11/11/2026", FREE, "26.00"))
        self.assertEqual(self.parts()[0]["ads_free"], Decimal(0))
        self.choose_category()
        AdsCredit.objects.update(day=date(2026, 11, 1))  # antes da primeira venda (10/11)
        self.assertEqual(self.parts()[0]["ads_free"], Decimal(0))
