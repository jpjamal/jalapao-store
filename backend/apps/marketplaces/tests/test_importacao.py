"""Spec 063 — leitura dos arquivos, importação dos pedidos e conferência com as vendas."""

import io
import zipfile
from datetime import date
from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.core import serializers

from apps.finance.models import CashEntry
from apps.marketplaces.infrastructure.shopee import read_file
from apps.marketplaces.models import ListingProduct, MarketplaceOrder
from apps.marketplaces.tests.base import HEADER, ShopTest, ads_csv, order, orders_xlsx
from apps.sales.models import Sale
from apps.supplies.models import ProductSupply, Supply, SupplyCategory, SupplyStock
from apps.supplies.services import adjust_supply_stock

LAMP = ("Luminária Teste 3D", "", "100.00", 1)
DOLL = ("Boneco Articulado", "1 Montado", "60.00", 1)


class ReadingTests(ShopTest):
    def test_063_C1_reconhece_os_tres_arquivos_pelo_conteudo(self):
        kinds = [
            self.upload(orders_xlsx(order("PEDIDO1", LAMP)), "qualquer.bin").json()["kind"],
            self.upload(ads_csv("general", "01/11/2026", "30/11/2026"), "a.txt").json()["kind"],
            self.upload(ads_csv("detailed", "01/11/2026", "30/11/2026"), "b.txt").json()["kind"],
        ]
        self.assertEqual(kinds, ["orders", "general", "detailed"])

    def test_063_C1_recusa_arquivo_errado_sem_gravar(self):
        bomb = io.BytesIO()
        with zipfile.ZipFile(bomb, "w", zipfile.ZIP_DEFLATED) as package:
            package.writestr("xl/workbook.xml", b"0" * (61 * 1024 * 1024))
        without_fee = [name for name in HEADER if name != "Taxa de comissão bruta"]
        wrong = {
            "texto": b"qualquer coisa", "vazio": b"", "binario": b"\xff\xfe\x00", "zip": b"PK\x03\x04quebrado",
            "bomba": bomb.getvalue(), "grande": b"a" * (5 * 1024 * 1024 + 1),
            "sem coluna": orders_xlsx(order("PEDIDO1", LAMP), header=without_fee),
            "sem pedido": orders_xlsx(), "outra planilha": orders_xlsx(header=["a", "b"]),
            "periodo": ads_csv("general", "30/11/2026", "01/11/2026"),
            "soma não fecha": ads_csv("detailed", "01/11/2026", "30/11/2026", ("58211111111", "X", "5.00"), shop="9.00"),
        }
        for name, content in wrong.items():
            with self.subTest(name):
                response = self.upload(content)
                self.assertEqual(response.status_code, 400, response.content)
                self.assertIn("file", response.json()["errors"])
        self.assertEqual(MarketplaceOrder.objects.count(), 0)

    def test_planilha_sem_motivo_de_cancelamento_e_aceita(self):
        # a Shopee tira essa coluna quando a exportação não tem pedido cancelado
        header = [name for name in HEADER if name != "Cancelar Motivo"]
        response = self.upload(orders_xlsx(order("PEDIDO1", LAMP), header=header))
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(MarketplaceOrder.objects.get().cancel_reason, "")

    def test_063_C1_relatorio_de_outra_loja_e_recusado(self):
        self.imported(ads_csv("general", "01/11/2026", "30/11/2026"))
        response = self.upload(ads_csv("general", "01/12/2026", "15/12/2026", shop_id="222"))
        self.assertEqual(response.status_code, 400)
        self.assertIn("outra loja", response.json()["errors"]["file"][0])

    def test_063_C2_dado_do_comprador_nao_e_gravado_nem_registrado(self):
        with self.assertLogs("apps.marketplaces", level="INFO") as logs:
            self.imported(orders_xlsx(order("PEDIDO1", LAMP)))
        saved = "".join(serializers.serialize("json", model.objects.all()) for model in self._models())
        for text in (saved, " ".join(logs.output)):
            for secret in ("segredo", "SEGREDO", "Segredo", "63999990000", "77000-000", "00000000000"):
                self.assertNotIn(secret, text.replace("00000000-0000", ""))
        self.assertNotIn("PEDIDO1", " ".join(logs.output))

    def _models(self):
        from django.apps import apps

        return apps.get_app_config("marketplaces").get_models()

    def test_063_C3_liquido_usa_taxas_brutas_uma_vez_por_pedido(self):
        _, parsed = read_file(orders_xlsx(order(
            "PEDIDO1", LAMP, DOLL, commission="22.40", service="4.00",
            **{"Taxa de comissão líquida": "10.00", "Cupom do vendedor": "5.00", "Cupom": "7.00",
               "Taxa de transação": "1.10", "Taxa de Envio Reversa": "2.00"},
        )))
        record = parsed.orders[0]
        self.assertEqual((record.gross, record.fees, record.seller_discount), (
            Decimal("160.00"), Decimal("27.50"), Decimal("5.00")))
        self.assertEqual(record.net, Decimal("125.50"))  # 160 − 5 − 27,50 − 2

    def test_pedido_com_valores_que_nao_se_explicam_e_listado_e_o_resto_segue(self):
        broken = order("PEDIDO2", LAMP, DOLL)
        broken[1]["Taxa de comissão bruta"] = "3.00"
        summary = self.imported(orders_xlsx(order("PEDIDO1", LAMP), broken))
        self.assertEqual((summary["new"], len(summary["problems"])), (1, 1))
        self.assertIn("PEDIDO2", summary["problems"][0])


class NewOrderTests(ShopTest):
    def setUp(self):
        super().setUp()
        self.box = Supply.objects.create(category=SupplyCategory.objects.get(name="Embalagens"), name="Caixa 063")
        adjust_supply_stock(supply_id=self.box.id, delta=5, reason="Inicial", actor=self.user)
        ProductSupply.objects.create(product=self.lamp, supply=self.box, quantity=1)

    def test_063_C4_pedido_novo_vira_venda_com_taxa_estoque_e_embalagem(self):
        before = self.footprint()
        self.imported(orders_xlsx(order("PEDIDO1", LAMP, status="A Enviar", commission="14.00", service="6.00")))
        self.assertEqual(self.footprint(), before)  # enviar o arquivo não mexe em nada
        self.assertEqual(self.cases()["PEDIDO1"]["situation"], "unmapped")
        self.link("Luminária Teste 3D", self.lamp)
        case = self.cases()["PEDIDO1"]
        self.assertEqual((case["situation"], case["suggested"], case["net"]), ("new", "create", "80.00"))
        sale = self.applied(PEDIDO1="create").get()
        self.assertEqual(
            (sale.channel, sale.reference, sale.external_id, sale.sold_on, sale.received_at),
            ("shopee", "PEDIDO1", "PEDIDO1", date(2026, 11, 10), None),
        )
        self.assertEqual((sale.gross, sale.platform_fee, sale.net), (Decimal(100), Decimal(20), Decimal(80)))
        self.assertEqual((self.stock(self.lamp), SupplyStock.objects.get(supply=self.box).quantity), (9, 4))
        self.assertEqual(CashEntry.objects.count(), 0)

    def test_063_C4_reenviar_e_reaplicar_nao_duplica(self):
        content = orders_xlsx(order("PEDIDO1", LAMP, status="A Enviar"))
        self.imported(content)
        self.link("Luminária Teste 3D", self.lamp)
        pk = self.cases()["PEDIDO1"]["id"]
        self.applied(PEDIDO1="create")
        self.assertEqual(self.imported(content)["unchanged"], 1)
        self.assertEqual(self.cases(), {})
        again = self.client.post("/api/v1/marketplace/reconciliation/apply/", {
            "orders": [{"id": pk, "action": "create"}]}, format="json")
        self.assertEqual(again.json(), {"applied": 1, "failed": []})
        self.assertEqual((Sale.objects.count(), self.stock(self.lamp)), (1, 9))

    def test_063_C8_cancelado_devolvido_e_nao_pago_nunca_viram_venda(self):
        self.imported(orders_xlsx(
            order("PEDIDO1", LAMP, status="Cancelado"), order("PEDIDO2", LAMP, status="Não pago"),
            order("PEDIDO3", LAMP, **{"Status da Devolução / Reembolso": "Solicitação aprovada"}),
            order("PEDIDO4", LAMP, **{"Returned quantity": 1}),
        ))
        body = self.client.get("/api/v1/marketplace/reconciliation/").json()
        self.assertEqual((body["orders"], body["cancelled"], body["unpaid"], body["returned"]), ([], 1, 1, 2))
        order_pk = MarketplaceOrder.objects.get(order_id="PEDIDO1").pk
        response = self.client.post("/api/v1/marketplace/reconciliation/apply/", {
            "orders": [{"id": str(order_pk), "action": "create"}]}, format="json")
        self.assertEqual((response.json()["applied"], Sale.objects.count()), (0, 0))

    def test_063_C8_cancelado_depois_de_importado_devolve_o_estoque(self):
        self.imported(orders_xlsx(order("PEDIDO1", LAMP, status="Enviado")))
        self.link("Luminária Teste 3D", self.lamp)
        self.applied(PEDIDO1="create")
        self.imported(orders_xlsx(order("PEDIDO1", LAMP, status="Cancelado", **{"Cancelar Motivo": "Desistiu"})))
        case = self.cases()["PEDIDO1"]
        self.assertEqual((case["situation"], case["suggested"], case["message"]), ("cancelled", "cancel", "Desistiu"))
        self.assertEqual(self.applied(PEDIDO1="cancel").get().status, "cancelled")
        self.assertEqual(self.stock(self.lamp), 10)
        self.assertEqual(self.cases(), {})

    def test_063_C10_planilha_antiga_nao_volta_a_situacao(self):
        self.imported(orders_xlsx(order("PEDIDO1", LAMP, status="Concluído")))
        self.assertEqual(self.imported(orders_xlsx(order("PEDIDO1", LAMP, status="A Enviar")))["older"], 1)
        self.assertEqual(MarketplaceOrder.objects.get().status, "completed")

    def test_063_C11_pedido_anterior_a_primeira_venda_e_ignorado(self):
        self.sale(self.lamp, "80", sold_on=date(2026, 10, 1), reference="PEDIDO1")
        summary = self.imported(orders_xlsx(
            order("PEDIDO1", LAMP, created="2026-09-30 22:00"),  # cadastrada: entra mesmo sendo da véspera
            order("PEDIDO2", LAMP, created="2026-09-30 23:00"), order("PEDIDO3", LAMP, created="2026-10-01 00:10"),
        ))
        self.assertEqual((summary["new"], summary["before_start"], summary["start"]), (2, 1, "2026-10-01"))

    def test_sem_estoque_avisa_e_nao_derruba_os_outros(self):
        self.imported(orders_xlsx(
            order("PEDIDO1", LAMP, created="2026-11-10 08:00"),
            order("PEDIDO2", ("Luminária Teste 3D", "", "100.00", 10), created="2026-11-11 08:00"),
        ))
        self.link("Luminária Teste 3D", self.lamp)
        cases = self.cases()
        self.assertEqual((cases["PEDIDO1"]["situation"], cases["PEDIDO2"]["situation"]), ("new", "no_stock"))
        self.assertIn("precisa de 10, há 9", cases["PEDIDO2"]["message"])
        result = self.apply(PEDIDO1="create", PEDIDO2="create").json()
        self.assertEqual((result["applied"], result["failed"][0]["order_id"]), (1, "PEDIDO2"))
        self.assertEqual((Sale.objects.count(), self.stock(self.lamp)), (1, 9))

    def test_recarga_retida_dos_pedidos_novos_usa_o_percentual_do_dono(self):
        self.client.patch("/api/v1/marketplace/settings/", {"ads_percent": "3.00"}, format="json")
        self.imported(orders_xlsx(order("PEDIDO1", LAMP, commission="20.00")))
        self.link("Luminária Teste 3D", self.lamp)
        sale = self.applied(PEDIDO1="create").get()
        self.assertEqual((sale.ads_withheld, sale.platform_fee, sale.net), (Decimal(3), Decimal(20), Decimal(77)))


class ProductLinkTests(ShopTest):
    def test_063_C9_aprende_com_a_venda_cadastrada_e_com_a_quantidade(self):
        self.sale(self.doll, "90", quantity=2, reference="PEDIDO1")
        summary = self.imported(orders_xlsx(
            order("PEDIDO1", ("Boneco Articulado", "2", "110.00", 1), commission="20.00"),
            order("PEDIDO2", ("Boneco Articulado [3]", "2", "110.00", 1), commission="20.00", created="2026-11-12 10:00"),
        ))
        self.assertEqual(summary["learned"], 1)
        self.assertEqual(ListingProduct.objects.get().units, 2)
        case = self.cases()["PEDIDO2"]
        self.assertEqual((case["situation"], case["products"]), ("new", [{"name": "Boneco Teste", "units": 2}]))

    def test_063_C9_vendas_que_discordam_nao_ensinam(self):
        self.sale(self.doll, "50", reference="PEDIDO1")
        self.sale(self.lamp, "50", reference="PEDIDO2")
        self.imported(orders_xlsx(order("PEDIDO1", DOLL), order("PEDIDO2", DOLL)))
        self.assertEqual(ListingProduct.objects.count(), 0)
        rows = self.client.get("/api/v1/marketplace/product-links/").json()["results"]
        self.assertEqual((rows[0]["variation"], rows[0]["orders"]), ("1 Montado", 2))
        # sugere pelo nome, sem gravar
        self.assertEqual((rows[0]["suggestion_id"], rows[0]["product_id"]), (str(self.doll.pk), None))

    def test_pedido_com_dois_itens_aprende_o_que_falta(self):
        self.sale(self.lamp, "80", reference="PEDIDO1")
        self.sale(self.lamp, "80", reference="PEDIDO2", items=[
            {"product_id": self.lamp.id, "quantity": 1, "unit_price": Decimal(80)},
            {"product_id": self.doll.id, "quantity": 1, "unit_price": Decimal(50)},
        ])
        self.imported(orders_xlsx(order("PEDIDO1", LAMP), order("PEDIDO2", LAMP, DOLL)))
        self.assertEqual(ListingProduct.objects.count(), 2)


class ExistingSaleTests(ShopTest):
    """Vendas que o dono já tinha registrado, só com o líquido."""

    def setUp(self):
        super().setUp()
        self.old = self.sale(self.lamp, "80", reference="PEDIDO1", received=True)
        self.before = self.footprint()

    def send(self, **columns):
        self.imported(orders_xlsx(order("PEDIDO1", LAMP, **columns)))
        return self.cases()["PEDIDO1"]

    def test_063_C5_completar_nao_muda_liquido_lucro_estoque_nem_caixa(self):
        case = self.send(commission="14.00", service="6.00")
        self.assertEqual((case["situation"], case["suggested"]), ("matched", "complete"))
        sale = self.applied(PEDIDO1="complete").get()
        self.assertEqual((sale.gross, sale.platform_fee), (Decimal(100), Decimal(20)))
        self.assertEqual((sale.net, sale.profit, sale.cost_total), (self.old.net, self.old.profit, self.old.cost_total))
        self.assertEqual(self.footprint(), self.before)
        revision = sale.revisions.get()
        self.assertEqual((revision.before["gross"], revision.after["gross"]), ("80.00", "100.00"))
        self.assertEqual(self.cases(), {})

    def test_063_C5_centavo_de_arredondamento_fica_na_taxa(self):
        case = self.send(commission="20.01")
        self.assertEqual(case["situation"], "matched")
        sale = self.applied(PEDIDO1="complete").get()
        self.assertEqual((sale.net, sale.platform_fee), (Decimal(80), Decimal(20)))
        self.assertEqual(MarketplaceOrder.objects.get().commission, Decimal("20.01"))

    def test_063_C6_diferenca_de_tres_por_cento_so_destaca_a_recarga(self):
        case = self.send(commission="17.00")  # líquido 83: faltam 3,00 na venda, 3% de 100
        self.assertEqual((case["situation"], case["suggested"], case["hint"], case["difference"]),
                         ("different", None, "ads", "3.00"))
        sale = self.applied(PEDIDO1="ads").get()
        self.assertEqual((sale.ads_withheld, sale.platform_fee, sale.net, sale.profit),
                         (Decimal(3), Decimal(17), self.old.net, self.old.profit))
        self.assertEqual(self.footprint(), self.before)

    def test_063_C6_usar_a_planilha_lanca_a_diferenca_no_caixa(self):
        case = self.send(commission="19.50")
        self.assertEqual((case["hint"], case["actions"]), (None, ["ads", "sheet", "keep"]))
        sale = self.applied(PEDIDO1="sheet").get()
        self.assertEqual((sale.net, sale.profit), (Decimal("80.50"), self.old.profit + Decimal("0.50")))
        entry = CashEntry.objects.get(description="Correção de valor de venda")
        self.assertEqual((entry.direction, entry.amount), ("in", Decimal("0.50")))

    def test_063_C6_manter_nao_muda_o_liquido_e_nao_pergunta_de_novo(self):
        self.assertEqual(self.send(commission="20.60")["actions"], ["sheet", "keep"])
        sale = self.applied(PEDIDO1="keep").get()
        self.assertEqual((sale.net, sale.platform_fee), (Decimal(80), Decimal(20)))
        self.assertEqual((self.footprint(), self.cases()), (self.before, {}))

    def test_valor_que_muda_depois_volta_para_a_conferencia(self):
        self.send(commission="20.00")
        self.applied(PEDIDO1="complete")
        self.assertEqual(self.send(commission="21.00")["situation"], "different")

    def test_produto_diferente_pede_conferencia_sem_acao(self):
        self.imported(orders_xlsx(order("PEDIDO9", LAMP)))
        self.link("Luminária Teste 3D", self.doll)
        case = self.send(commission="20.00")
        self.assertEqual((case["situation"], case["actions"]), ("mismatch", []))

    def test_venda_cancelada_aqui_nao_e_recriada(self):
        self.client.post(f"/api/v1/sales/{self.old.pk}/cancel/")
        case = self.send(commission="20.00")
        self.assertEqual((case["situation"], case["actions"]), ("closed", ["dismiss"]))
        self.applied(PEDIDO1="dismiss")
        self.assertEqual((self.cases(), Sale.objects.count()), ({}, 1))


class UnnumberedSaleTests(ShopTest):
    def setUp(self):
        super().setUp()
        self.imported(orders_xlsx(order("PEDIDO0", LAMP)))
        self.link("Luminária Teste 3D", self.lamp)
        self.old = self.sale(self.lamp, "80", sold_on=date(2026, 11, 12))

    def test_063_C7_pergunta_antes_de_criar_e_liga_a_venda_escolhida(self):
        self.imported(orders_xlsx(order("PEDIDO0", LAMP, commission="20.00")))
        case = self.cases()["PEDIDO0"]
        self.assertEqual((case["situation"], case["suggested"], case["actions"]),
                         ("similar", None, ["link", "create"]))
        self.assertEqual(case["sale"]["id"], str(self.old.pk))
        sale = self.applied(PEDIDO0="link").get()
        self.assertEqual((sale.external_id, sale.reference, sale.gross, sale.net),
                         ("PEDIDO0", "PEDIDO0", Decimal(100), Decimal(80)))
        self.assertEqual(self.stock(self.lamp), 9)

    def test_063_C7_ligada_com_valor_diferente_volta_para_o_dono_escolher(self):
        self.imported(orders_xlsx(order("PEDIDO0", LAMP, commission="19.00")))
        self.applied(PEDIDO0="link")
        self.assertEqual(self.cases()["PEDIDO0"]["situation"], "different")

    def test_063_C7_outra_venda_cria_uma_nova(self):
        self.applied(PEDIDO0="create")
        self.assertEqual((Sale.objects.count(), self.stock(self.lamp)), (2, 8))

    def test_063_C7_uma_venda_so_serve_a_um_pedido(self):
        self.imported(orders_xlsx(order("PEDIDO1", LAMP), order("PEDIDO2", LAMP)))
        cases = self.cases()
        # os três podem ser aquela venda: nenhum vem marcado, e ligar o segundo à mesma venda é recusado
        self.assertEqual({(case["situation"], case["suggested"]) for case in cases.values()}, {("similar", None)})
        result = self.apply(PEDIDO0="link", PEDIDO1="link").json()
        self.assertEqual((result["applied"], len(result["failed"]), Sale.objects.count()), (1, 1, 1))


class PermissionTests(ShopTest):
    def test_063_C16_cada_acao_exige_a_sua_permissao(self):
        self.sale(self.lamp, "80", reference="PEDIDO1", received=True)
        self.imported(orders_xlsx(order("PEDIDO1", LAMP, commission="19.00"), order("PEDIDO2", LAMP)))
        cases = self.cases()

        def attempt(order_id, action, *permissions):
            user = get_user_model().objects.create_user(f"u-{order_id}-{action}-{len(permissions)}")
            names = ["view_sale", "view_marketplaceorder", "change_marketplaceorder", *permissions]
            user.user_permissions.set(Permission.objects.filter(codename__in=names))
            self.client.force_authenticate(user)
            return self.client.post("/api/v1/marketplace/reconciliation/apply/", {
                "orders": [{"id": cases[order_id]["id"], "action": action}]}, format="json").status_code

        self.assertEqual(attempt("PEDIDO2", "create", "add_sale"), 403)
        self.assertEqual(attempt("PEDIDO1", "sheet", "change_sale"), 403)
        self.assertEqual(attempt("PEDIDO1", "keep"), 403)
        self.assertEqual(attempt("PEDIDO1", "keep", "change_sale"), 200)
        self.client.force_authenticate(get_user_model().objects.create_user("sem-nada"))
        for path in ("imports", "reconciliation", "product-links", "settings", "performance", "orders"):
            self.assertEqual(self.client.get(f"/api/v1/marketplace/{path}/").status_code, 403, path)
        self.assertEqual(self.upload(b"x").status_code, 403)

    def test_erro_inesperado_em_um_pedido_desfaz_so_ele(self):
        self.imported(orders_xlsx(order("PEDIDO1", LAMP)))
        self.link("Luminária Teste 3D", self.lamp)
        with patch("apps.marketplaces.services.orders.MarketplaceOrder.save", side_effect=RuntimeError):
            with self.assertRaises(RuntimeError):
                self.apply(PEDIDO1="create")
        self.assertEqual((Sale.objects.count(), self.stock(self.lamp)), (0, 10))
