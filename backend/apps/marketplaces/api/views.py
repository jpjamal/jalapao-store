from django.db.models import Max
from django.db.models.functions import Coalesce, TruncDate
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.decorators import action as route
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.api.pagination import SizedPagination
from apps.common.api.views import DashboardQuery
from apps.common.filters import range_filterset
from apps.common.services.dashboard import period_bounds
from apps.marketplaces.api.serializers import (
    LastImportsSerializer,
    ApplyInput,
    ApplyResultSerializer,
    ChannelQuery,
    ChannelSettingsSerializer,
    ImportBatchSerializer,
    ImportInput,
    LaunchInput,
    LaunchResultSerializer,
    MarketplaceOrderSerializer,
    PaymentsInput,
    PaymentsSerializer,
    PerformanceSerializer,
    ProductLinkInput,
    ProductLinksSerializer,
    RechargesSerializer,
    ReconciliationSerializer,
)
from apps.marketplaces.models import CHANNELS, ImportBatch, MarketplaceOrder
from apps.marketplaces.services import links, orders, payments, recharges
from apps.marketplaces.services.channel import settings_for, update_settings
from apps.marketplaces.services.imports import import_file
from apps.marketplaces.services.performance import estimated_ads, performance

VIEW = ["sales.view_sale", "marketplaces.view_marketplaceorder"]
SALE = ["sales.change_sale"]
# o que cada ação da conferência mexe (063-C16)
ACTION_PERMISSIONS = {
    orders.CREATE: ["sales.add_sale", "inventory.add_movement", "supplies.add_supplymovement"],
    orders.CANCEL: [*SALE, "inventory.add_movement", "finance.add_cashentry", "supplies.add_supplymovement"],
    orders.SHEET: [*SALE, "finance.add_cashentry"],
}


def _require(request, *permissions):
    if not request.user.has_perms(permissions):
        raise PermissionDenied()


def _read(serializer_class, data):
    serializer = serializer_class(data=data)
    serializer.is_valid(raise_exception=True)
    return serializer.validated_data


class ImportBatchViewSet(mixins.ListModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet):
    """Arquivos da Shopee já enviados e o envio de um novo (spec 063). Enviar só guarda o que o arquivo informa."""

    queryset = ImportBatch.objects.select_related("actor")
    serializer_class = ImportBatchSerializer
    filterset_fields = ["channel", "kind"]
    ordering_fields = ["created_at"]
    parser_classes = [MultiPartParser]
    pagination_class = SizedPagination

    @extend_schema(request={"multipart/form-data": ImportInput}, responses={201: ImportBatchSerializer})
    def create(self, request):
        data = _read(ImportInput, request.data)
        upload = data["file"]
        batch = import_file(name=upload.name, content=upload.read(), actor=request.user, expect=data["expect"])
        return Response(self.get_serializer(batch).data, status=status.HTTP_201_CREATED)

    @extend_schema(responses=LastImportsSerializer)
    @route(detail=False, methods=["get"], filterset_fields=None, pagination_class=None)
    def last(self, request):
        """A data do último envio de cada tipo de arquivo (spec 071)."""
        found = dict(
            self.get_queryset().values("kind").annotate(last=Max("created_at")).values_list("kind", "last")
        )
        return Response(LastImportsSerializer({kind: found.get(kind) for kind, _ in ImportBatch.Kind.choices}).data)


class ReconciliationView(APIView):
    """Conferência dos pedidos importados com as vendas da loja."""

    permission_classes = [IsAuthenticated]

    @extend_schema(parameters=[ChannelQuery], responses=ReconciliationSerializer)
    def get(self, request):
        _require(request, *VIEW)
        channel = _read(ChannelQuery, request.query_params)["channel"]
        return Response(ReconciliationSerializer(orders.reconciliation(channel)).data)


class ReconciliationApplyView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(request=ApplyInput, responses=ApplyResultSerializer)
    def post(self, request):
        data = _read(ApplyInput, request.data)
        _require(request, *VIEW, "marketplaces.change_marketplaceorder")
        for action in {choice["action"] for choice in data["orders"]}:
            _require(request, *ACTION_PERMISSIONS.get(action, SALE))
        result = orders.apply(channel=data["channel"], choices=data["orders"], actor=request.user)
        return Response(ApplyResultSerializer(result).data)


class ProductLinksView(APIView):
    """Qual produto da loja sai do estoque em cada anúncio e variação."""

    permission_classes = [IsAuthenticated]

    @extend_schema(parameters=[ChannelQuery], responses=ProductLinksSerializer)
    def get(self, request):
        _require(request, *VIEW, "catalog.view_product")
        channel = _read(ChannelQuery, request.query_params)["channel"]
        return Response(ProductLinksSerializer({"results": links.overview(channel)}).data)

    @extend_schema(request=ProductLinkInput, responses=ProductLinksSerializer)
    def put(self, request):
        _require(request, "catalog.view_product", "marketplaces.change_listingproduct")
        data = _read(ProductLinkInput, request.data)
        links.set_link(**data)
        return Response(ProductLinksSerializer({"results": links.overview(data["listing"].channel)}).data)


class ChannelSettingsView(APIView):
    """Data inicial, recarga automática de Ads e a categoria das recargas no Caixa."""

    permission_classes = [IsAuthenticated]

    @extend_schema(parameters=[ChannelQuery], responses=ChannelSettingsSerializer)
    def get(self, request):
        _require(request, *VIEW)
        channel = _read(ChannelQuery, request.query_params)["channel"]
        return Response(ChannelSettingsSerializer(settings_for(channel)).data)

    @extend_schema(parameters=[ChannelQuery], request=ChannelSettingsSerializer, responses=ChannelSettingsSerializer)
    def patch(self, request):
        _require(request, "marketplaces.change_channelsettings")
        channel = _read(ChannelQuery, request.query_params)["channel"]
        serializer = ChannelSettingsSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        if "ads_category" in serializer.validated_data:
            _require(request, "finance.change_cashcategory")
        return Response(ChannelSettingsSerializer(
            update_settings(channel=channel, data=serializer.validated_data)
        ).data)


class RechargesView(APIView):
    """Recargas do extrato de Ads: as que já estão no Caixa, as que faltam e o lançamento das que faltam."""

    permission_classes = [IsAuthenticated]

    @extend_schema(parameters=[ChannelQuery], responses=RechargesSerializer)
    def get(self, request):
        _require(request, *VIEW, "finance.view_cashentry")
        channel = _read(ChannelQuery, request.query_params)["channel"]
        return Response(RechargesSerializer(recharges.overview(settings_for(channel))).data)

    @extend_schema(request=LaunchInput, responses=LaunchResultSerializer)
    def post(self, request):
        _require(request, *VIEW, "finance.add_cashentry")
        data = _read(LaunchInput, request.data)
        created = recharges.launch(channel=data["channel"], ids=data["recharges"], actor=request.user)
        return Response(LaunchResultSerializer({"created": created}).data)


class PaymentsView(APIView):
    """Pagamentos do balanço diante dos pedidos: o que marcar como recebido, corrigir ou voltar para A receber."""

    permission_classes = [IsAuthenticated]

    @extend_schema(parameters=[ChannelQuery], responses=PaymentsSerializer)
    def get(self, request):
        _require(request, *VIEW, "finance.view_cashentry")
        channel = _read(ChannelQuery, request.query_params)["channel"]
        return Response(PaymentsSerializer(payments.overview(channel)).data)

    @extend_schema(request=PaymentsInput, responses=ApplyResultSerializer)
    def post(self, request):
        _require(request, *VIEW, *SALE, "finance.add_cashentry")
        data = _read(PaymentsInput, request.data)
        result = payments.apply(channel=data["channel"], choices=data["payments"], actor=request.user)
        return Response(ApplyResultSerializer(result).data)


class PerformanceQuery(DashboardQuery):
    """Os mesmos atalhos de período do Painel, e o marketplace (vazio: todos)."""

    channel = serializers.ChoiceField(choices=CHANNELS, required=False, allow_blank=True, default="")


class PerformanceView(APIView):
    """Ads e lucro por período, marketplace e produto."""

    permission_classes = [IsAuthenticated]

    @extend_schema(parameters=[PerformanceQuery], responses=PerformanceSerializer)
    def get(self, request):
        _require(request, *VIEW, "catalog.view_product", "finance.view_cashentry")
        data = _read(PerformanceQuery, request.query_params)
        period = period_bounds(data["periodo"], data.get("de"), data.get("ate"), timezone.localdate())
        result = performance(channel=data["channel"], start=period.start, end=period.end)
        return Response(PerformanceSerializer(result).data)


class MarketplaceOrderViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    """Pedidos importados, com taxas, Ads retido e Ads estimado."""

    # o período usa a data da venda, como os totais; sem venda, a do pedido
    queryset = MarketplaceOrder.objects.select_related("sale").prefetch_related("lines", "sale__items").annotate(
        counted_on=Coalesce("sale__sold_on", TruncDate("ordered_at"))
    )
    serializer_class = MarketplaceOrderSerializer
    filterset_class = range_filterset(
        MarketplaceOrder, date_field="counted_on", fields=["channel", "status"]
    )
    search_fields = ["order_id", "lines__title"]
    pagination_class = SizedPagination
    ordering_fields = ["ordered_at", "gross", "net"]

    def list(self, request, *args, **kwargs):
        _require(request, *VIEW)
        page = self.paginate_queryset(self.filter_queryset(self.get_queryset()))
        context = {**self.get_serializer_context(), "ads": estimated_ads([order.sale for order in page])}
        return self.get_paginated_response(self.get_serializer_class()(page, many=True, context=context).data)
