"""Rotas do contexto marketplaces (spec 063): importar, conferir e analisar."""
from django.urls import path
from rest_framework.routers import SimpleRouter

from apps.marketplaces.api.views import (
    ChannelSettingsView,
    ImportBatchViewSet,
    MarketplaceOrderViewSet,
    PaymentsView,
    PerformanceView,
    ProductLinksView,
    RechargesView,
    ReconciliationApplyView,
    ReconciliationView,
)

router = SimpleRouter()
router.register("marketplace/imports", ImportBatchViewSet)
router.register("marketplace/orders", MarketplaceOrderViewSet)
urlpatterns = [
    path("marketplace/reconciliation/", ReconciliationView.as_view()),
    path("marketplace/reconciliation/apply/", ReconciliationApplyView.as_view()),
    path("marketplace/product-links/", ProductLinksView.as_view()),
    path("marketplace/recharges/", RechargesView.as_view()),
    path("marketplace/payments/", PaymentsView.as_view()),
    path("marketplace/settings/", ChannelSettingsView.as_view()),
    path("marketplace/performance/", PerformanceView.as_view()),
    *router.urls,
]
