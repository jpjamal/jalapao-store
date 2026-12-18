"""Rotas do estoque: ajustes (movimentações) e entradas de compra ou produção."""
from rest_framework.routers import SimpleRouter

from apps.inventory.api.views import MovementViewSet, ReceiptViewSet, SerialViewSet

router = SimpleRouter()
router.register("movements", MovementViewSet)
router.register("receipts", ReceiptViewSet)
router.register("serials", SerialViewSet)
urlpatterns = router.urls
