"""Taxa de Devolução Fácil Shopee: a planilha de pedidos traz, o balanço desconta (17/12/2026: R$ 0,49 por pedido)."""

from decimal import Decimal

from apps.marketplaces.models import MarketplaceOrder
from apps.marketplaces.tests.base import HEADER, ShopTest, order, orders_xlsx

LAMP = ("Luminária Teste 3D", "", "100.00", 1)
WITH_FEE = [*HEADER, "Devolução Fácil Shopee"]
FEE = {"Devolução Fácil Shopee": "0.49"}


class DevolucaoFacilTests(ShopTest):
    def test_pedido_novo_desconta_a_taxa_do_liquido(self):
        self.imported(orders_xlsx(order("PEDIDO1", LAMP, commission="14.00", **FEE), header=WITH_FEE))
        self.link("Luminária Teste 3D", self.lamp)
        self.assertEqual(self.cases()["PEDIDO1"]["net"], "85.51")
        sale = self.applied(PEDIDO1="create").get()
        self.assertEqual((sale.platform_fee, sale.net), (Decimal("14.49"), Decimal("85.51")))

    def test_pedido_conferido_continua_conferido_quando_so_aparece_a_taxa(self):
        self.imported(orders_xlsx(order("PEDIDO1", LAMP, commission="14.00")))
        self.link("Luminária Teste 3D", self.lamp)
        self.applied(PEDIDO1="create")
        summary = self.imported(orders_xlsx(order("PEDIDO1", LAMP, commission="14.00", **FEE), header=WITH_FEE))
        self.assertEqual(summary["updated"], 1)
        self.assertEqual(self.cases(), {})
        stored = MarketplaceOrder.objects.get()
        self.assertEqual((stored.net, stored.checked_net), (Decimal("85.51"), Decimal("85.51")))

    def test_outra_mudanca_junto_volta_para_conferencia(self):
        self.imported(orders_xlsx(order("PEDIDO1", LAMP, commission="14.00")))
        self.link("Luminária Teste 3D", self.lamp)
        self.applied(PEDIDO1="create")
        self.imported(orders_xlsx(order("PEDIDO1", LAMP, commission="16.00", **FEE), header=WITH_FEE))
        self.assertEqual(self.cases()["PEDIDO1"]["situation"], "different")
