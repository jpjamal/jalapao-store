"""Spec 063 — o mesmo pedido aplicado por duas solicitações ao mesmo tempo (clique duplo, duas abas)."""

from datetime import date
from decimal import Decimal
from threading import Barrier, Thread
from unittest import skipUnless

from django.contrib.auth import get_user_model
from django.db import close_old_connections, connection, connections
from django.test import TransactionTestCase
from django.utils import timezone

from apps.catalog.models import Product
from apps.inventory.models import Stock
from apps.inventory.services import adjust_stock
from apps.marketplaces.models import ListingProduct, MarketplaceOrder, ShopListing
from apps.marketplaces.services import orders
from apps.marketplaces.services.imports import import_file
from apps.marketplaces.tests.base import order, orders_xlsx
from apps.sales.models import Sale


@skipUnless(connection.vendor == "postgresql", "Bloqueio de linha exige PostgreSQL")
class SimultaneousApplyTests(TransactionTestCase):
    def test_063_C4_dois_cliques_criam_uma_venda_so(self):
        user = get_user_model().objects.create_superuser("concorrencia-063")
        product = Product.objects.create(name="Peça 063")
        adjust_stock(product_id=product.id, delta=5, reason="Inicial", actor=user, unit_cost=Decimal("10"))
        day = timezone.localdate()
        import_file(name="a.xlsx", actor=user, content=orders_xlsx(
            order("PEDIDO1", ("Peça 3D", "", "50.00", 1), created=f"{day} 00:00")
        ))
        ListingProduct.objects.create(listing=ShopListing.objects.get(), product=product)
        choice = {"id": MarketplaceOrder.objects.get().pk, "action": orders.CREATE}
        start, results, errors = Barrier(2, timeout=10), [], []

        def click():
            try:
                close_old_connections()
                start.wait()
                results.append(orders.apply(channel="shopee", choices=[dict(choice)], actor=user))
            except Exception as exc:
                errors.append(exc)
            finally:
                connections.close_all()

        threads = [Thread(target=click) for _ in range(2)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(20)
        self.assertEqual((errors, [result["failed"] for result in results]), ([], [[], []]))
        self.assertEqual((Sale.objects.count(), Stock.objects.get(product=product).quantity), (1, 4))
        self.assertIsInstance(Sale.objects.get().sold_on, date)
