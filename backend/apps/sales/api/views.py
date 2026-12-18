from datetime import date

from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema, inline_serializer
from rest_framework import mixins, serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from apps.sales.api.filters import SaleFilter
from apps.sales.api.serializers import (
    AttachLabelInput,
    AttachLabelOutput,
    LastPricesOutput,
    SaleEditInput,
    SaleInput,
    ReceivablesOutput,
    ReceivablesQuery,
    ReceiveInput,
    SalePreviewInput,
    SalePreviewOutput,
    SaleLabelInput,
    SaleLabelSerializer,
    SaleSerializer,
)
from django.db.models import Prefetch
from apps.inventory.api.serializers import SaleSerialInput, SaleSkipInput
from apps.inventory.models import SaleSerial
from apps.inventory.serials import record_sale_serial, skip_serial, unlink_sale_serial
from apps.sales.models import Sale, SaleLabel
from apps.sales.receivables import receivables
from apps.sales.services import (
    attach_label_by_order,
    cancel_sale,
    create_sale,
    delete_sale,
    edit_sale,
    last_prices,
    preview_sale,
    receive_sale,
    save_sale_label,
    undo_receipt,
)


class SaleViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    # números de série lidos (spec 075) vêm junto, sem uma consulta por pedido
    queryset = Sale.objects.select_related("label").prefetch_related(
        "items", "supply_lines",
        Prefetch("serials", queryset=SaleSerial.objects.filter(removed_at__isnull=True).select_related("unit")),
    ).all()
    serializer_class = SaleSerializer
    filterset_class = SaleFilter
    search_fields = ["reference", "external_id", "items__product_name"]
    ordering_fields = ["sold_on", "created_at", "gross", "net", "profit", "channel", "status", "received_at", "reference"]
    ordering_text_fields = ["reference"]

    def get_queryset(self):
        queryset = super().get_queryset()
        return queryset.filter(deleted_at__isnull=True) if self.action == "list" else queryset

    def list(self, request, *args, **kwargs):
        """Pedidos da loja, com o Ads estimado e o lucro após Ads de cada um (spec 065)."""
        from apps.marketplaces.services.performance import estimated_ads

        page = self.paginate_queryset(self.filter_queryset(self.get_queryset()))
        # o gasto com Ads vem dos relatórios importados: só para quem pode vê-los
        ads = estimated_ads(page) if request.user.has_perm("marketplaces.view_marketplaceorder") else {}
        context = {**self.get_serializer_context(), "ads": ads}
        return self.get_paginated_response(SaleSerializer(page, many=True, context=context).data)

    @extend_schema(request=SaleEditInput, responses=SaleSerializer)
    def partial_update(self, request, pk=None):
        serializer = SaleEditInput(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        # corrigir itens mexe no estoque; corrigir insumos mexe no saldo de insumos (spec 042)
        changes_items = data.get("remove_items") or any(
            not row.get("id") or "quantity" in row for row in data.get("items", [])
        )
        if changes_items and not request.user.has_perm("inventory.add_movement"):
            raise PermissionDenied("Sem permissão para movimentar o estoque.")
        if "supplies" in data and not request.user.has_perm("supplies.add_supplymovement"):
            raise PermissionDenied("Sem permissão para movimentar os insumos.")
        sale = edit_sale(sale_id=self.get_object().id, data=serializer.validated_data, actor=request.user)
        return Response(SaleSerializer(sale).data)

    @extend_schema(request=None, responses={204: None})
    def destroy(self, request, pk=None):
        if not request.user.has_perm("sales.delete_sale"):
            raise PermissionDenied("Sem permissão para excluir pedidos.")
        self._change_permission()
        sale = self.get_object()
        if sale.supply_lines.filter(taken__gt=0).exists() and not request.user.has_perm("supplies.add_supplymovement"):
            raise PermissionDenied("Sem permissão para devolver os insumos deste pedido.")
        delete_sale(sale_id=sale.id, actor=request.user)
        return Response(status=204)

    @extend_schema(request=SaleInput, responses={201: SaleSerializer})
    def create(self, request):
        if not request.user.has_perm("inventory.add_movement"):
            raise PermissionDenied("Sem permissão para baixar estoque.")
        serializer = SaleInput(data=request.data)
        serializer.is_valid(raise_exception=True)
        if serializer.validated_data.get("supplies") and not request.user.has_perm("supplies.add_supplymovement"):
            raise PermissionDenied("Sem permissão para baixar insumos.")
        sale = create_sale(data=serializer.validated_data, actor=request.user)
        return Response(SaleSerializer(sale).data, status=201)

    @extend_schema(request=SalePreviewInput, responses=SalePreviewOutput)
    @action(detail=False, methods=["post"])
    def preview(self, request):
        """Prévia do líquido e do lucro antes de confirmar (spec 048). Não grava nada."""
        if not request.user.has_perm("sales.add_sale"):
            raise PermissionDenied("Sem permissão para registrar pedidos.")
        serializer = SalePreviewInput(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(SalePreviewOutput(preview_sale(data=serializer.validated_data)).data)

    @extend_schema(responses=LastPricesOutput)
    @action(detail=False, methods=["get"], url_path="last-prices", filterset_class=None, pagination_class=None)
    def last_prices(self, request):
        """Último preço de venda de cada produto, geral e por canal (spec 059), para pré-preencher o formulário."""
        return Response(LastPricesOutput({"results": last_prices()}).data)

    def _change_permission(self):
        if not self.request.user.has_perms(
            ["sales.change_sale", "inventory.add_movement", "finance.add_cashentry"]
        ):
            raise PermissionDenied("Sem permissão para movimentar pedido, estoque e caixa.")

    @extend_schema(request=ReceiveInput, responses=SaleSerializer)
    @action(detail=True, methods=["post"])
    def receive(self, request, pk=None):
        self._change_permission()
        serializer = ReceiveInput(data=request.data)
        serializer.is_valid(raise_exception=True)
        sale = receive_sale(
            sale_id=self.get_object().id, actor=request.user,
            received_on=serializer.validated_data.get("received_on"),
        )
        return Response(SaleSerializer(sale).data)

    @extend_schema(request=None, responses=SaleSerializer)
    @action(detail=True, methods=["post"], url_path="undo-receive")
    def undo_receive(self, request, pk=None):
        """Volta para A receber e tira o valor do Caixa (spec 067)."""
        self._change_permission()
        return Response(SaleSerializer(undo_receipt(sale_id=self.get_object().id, actor=request.user)).data)

    @extend_schema(parameters=[ReceivablesQuery], responses=ReceivablesOutput)
    @action(detail=False, methods=["get"], filterset_class=None, pagination_class=None)
    def receivables(self, request):
        """Quanto falta receber e quanto já foi pago, por mês (spec 067)."""
        query = ReceivablesQuery(data=request.query_params)
        query.is_valid(raise_exception=True)
        month = query.validated_data["month"]
        return Response(ReceivablesOutput(receivables(
            channel=query.validated_data["channel"], today=timezone.localdate(),
            month=date(int(month[:4]), int(month[5:]), 1) if month else None,
        )).data)

    @extend_schema(request=None, responses=SaleSerializer)
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        self._change_permission()
        if self.get_object().supply_lines.filter(taken__gt=0).exists() and not request.user.has_perm(
            "supplies.add_supplymovement"
        ):
            raise PermissionDenied("Sem permissão para devolver os insumos deste pedido.")
        return Response(SaleSerializer(cancel_sale(sale_id=self.get_object().id, actor=request.user)).data)

    def _serials_answer(self, sale_id, status=200):
        return Response(SaleSerializer(self.get_queryset().get(pk=sale_id)).data, status=status)

    @extend_schema(request=SaleSerialInput, responses={201: SaleSerializer})
    @action(detail=True, methods=["post"], url_path="serials")
    def serials(self, request, pk=None):
        """Lê o número de série de uma unidade que saiu neste pedido (spec 075)."""
        self._change_permission()
        data = SaleSerialInput(data=request.data)
        data.is_valid(raise_exception=True)
        sale = self.get_object()
        record_sale_serial(sale_id=sale.id, product_id=data.validated_data["product_id"],
                           serial=data.validated_data["serial"], actor=request.user)
        return self._serials_answer(sale.id, status=201)

    @extend_schema(request=None, responses=SaleSerializer,
                   parameters=[OpenApiParameter("link_id", str, OpenApiParameter.PATH, description="Leitura no pedido")])
    @action(detail=True, methods=["post"], url_path=r"serials/(?P<link_id>[^/.]+)/unlink")
    def unlink_serial(self, request, pk=None, link_id=None):
        self._change_permission()
        sale = self.get_object()
        unlink_sale_serial(sale_id=sale.id, link_id=link_id, actor=request.user)
        return self._serials_answer(sale.id)

    @extend_schema(request=SaleSkipInput, responses=SaleSerializer)
    @action(detail=True, methods=["post"], url_path="serials/skip")
    def skip_serial(self, request, pk=None):
        return self._skip(request, undo=False)

    @extend_schema(request=SaleSkipInput, responses=SaleSerializer)
    @action(detail=True, methods=["post"], url_path="serials/unskip")
    def unskip_serial(self, request, pk=None):
        return self._skip(request, undo=True)

    def _skip(self, request, undo):
        self._change_permission()
        data = SaleSkipInput(data=request.data)
        data.is_valid(raise_exception=True)
        sale = self.get_object()
        skip_serial(sale_id=sale.id, product_id=data.validated_data["product_id"], actor=request.user, undo=undo)
        return self._serials_answer(sale.id)

    @extend_schema(
        methods=["GET"],
        request=None,
        responses=SaleLabelSerializer,
    )
    @extend_schema(
        methods=["PUT"],
        request=SaleLabelInput,
        responses=SaleLabelSerializer,
    )
    @action(detail=True, methods=["get", "put"])
    def label(self, request, pk=None):
        sale = self.get_object()
        if request.method == "GET":
            try:
                saved = sale.label
            except SaleLabel.DoesNotExist:
                from rest_framework.exceptions import NotFound

                raise NotFound("Este pedido ainda não tem etiqueta salva.")
            return Response(SaleLabelSerializer(saved).data)
        serializer = SaleLabelInput(data=request.data)
        serializer.is_valid(raise_exception=True)
        saved = save_sale_label(sale_id=sale.id, data=serializer.validated_data, actor=request.user)
        return Response(SaleLabelSerializer(saved).data)

    @extend_schema(request=AttachLabelInput, responses=AttachLabelOutput)
    @action(detail=False, methods=["post"], url_path="attach-label", filterset_class=None, pagination_class=None)
    def attach_label(self, request):
        """Guarda uma etiqueta do arquivo em lote no pedido com o número lido nela (spec 071)."""
        if not request.user.has_perm("sales.change_sale"):
            raise PermissionDenied("Sem permissão para guardar etiquetas nos pedidos.")
        data = AttachLabelInput(data=request.data)
        data.is_valid(raise_exception=True)
        result = attach_label_by_order(**data.validated_data, actor=request.user)
        return Response(AttachLabelOutput(result).data)

    # ---------- vendas do Mercado Livre, importadas sob comando do dono (spec 015) ----------

    def _import_permission(self):
        if not self.request.user.has_perms(["inventory.add_movement", "integrations.view_marketplaceaccount"]):
            raise PermissionDenied("Sem permissão para importar pedidos e baixar estoque.")

    @staticmethod
    def _integracao(chamada):
        """Erro do marketplace vira 400 legível, não 500."""
        from django.core.exceptions import ValidationError

        from apps.integrations.domain.ports import IntegrationError

        try:
            return chamada()
        except IntegrationError as exc:
            raise ValidationError({"integration": str(exc)}) from exc

    @extend_schema(
        parameters=[OpenApiParameter("days", int, required=False, description="Últimos N dias (1 a 90)")],
        responses=inline_serializer(
            name="MlOrdersPreview", fields={"pedidos": serializers.ListField(child=serializers.DictField())}
        ),
    )
    @action(detail=False, methods=["get"], url_path="ml-preview")
    def ml_preview(self, request):
        """Pedidos do Mercado Livre e a situação de cada um na loja. Só leitura."""
        from apps.integrations.services.mercado_livre.pedidos import previa

        self._import_permission()
        try:
            dias = max(1, min(int(request.query_params.get("days") or 30), 90))
        except ValueError:
            raise serializers.ValidationError({"days": "Informe um número de dias."})
        return Response({"pedidos": self._integracao(lambda: previa(dias))})

    @extend_schema(
        request=inline_serializer(
            name="MlOrdersImport",
            fields={"order_ids": serializers.ListField(child=serializers.CharField(max_length=40))},
        ),
        responses=inline_serializer(
            name="MlOrdersImported",
            fields={
                "importadas": serializers.ListField(child=serializers.CharField()),
                "canceladas": serializers.ListField(child=serializers.CharField()),
                "ignoradas": serializers.ListField(child=serializers.DictField()),
                "falhas": serializers.ListField(child=serializers.DictField()),
            },
        ),
    )
    @action(detail=False, methods=["post"], url_path="ml-import")
    def ml_import(self, request):
        """Cria as vendas dos pedidos escolhidos e cancela as dos pedidos cancelados."""
        from apps.integrations.services.mercado_livre.pedidos import importar

        self._import_permission()
        if not request.user.has_perms(["sales.change_sale", "finance.add_cashentry"]):
            raise PermissionDenied("Sem permissão para cancelar pedidos importados.")
        ids = request.data.get("order_ids")
        if not isinstance(ids, list) or not ids or len(ids) > 200:
            raise serializers.ValidationError({"order_ids": "Escolha de 1 a 200 pedidos."})
        if not all(str(i).isdigit() and len(str(i)) <= 40 for i in ids):
            raise serializers.ValidationError({"order_ids": "Código de pedido inválido."})
        return Response(self._integracao(lambda: importar(ids, actor=request.user)))
