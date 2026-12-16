from decimal import Decimal

from django.db import connection
from django.http import JsonResponse
from django.utils import timezone
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.certificado import estado as estado_do_certificado
from apps.common.services import dashboard
from apps.finance.services import unclassified_count
from apps.integrations.services.avisos import autorizacoes_a_vencer


def health(request):
    with connection.cursor() as cursor:
        cursor.execute("SELECT 1")
    return JsonResponse({"ok": True})


class DashboardQuery(serializers.Serializer):
    """Período do painel (spec 045): um dos atalhos, ou `personalizado` com `de` e `ate`."""

    periodo = serializers.ChoiceField(choices=dashboard.PERIODS, default="mes")
    de = serializers.DateField(required=False)
    ate = serializers.DateField(required=False)

    def validate(self, attrs):
        if attrs["periodo"] != "personalizado":
            return attrs
        de, ate = attrs.get("de"), attrs.get("ate")
        if not de or not ate:
            raise serializers.ValidationError({"de": "Informe o início e o fim do período."})
        if de > ate:
            raise serializers.ValidationError({"de": "O início não pode ser depois do fim."})
        if ate > timezone.localdate():
            raise serializers.ValidationError({"ate": "O período não pode terminar no futuro."})
        if (ate - de).days >= dashboard.MAX_DAYS:
            raise serializers.ValidationError({"de": "Escolha um período de até 3 anos."})
        return attrs


def _money(value):
    return None if value is None else str(value)


def _jsonable(value):
    """Decimal vira texto (como no resto da API); listas e dicionários são percorridos."""
    if isinstance(value, Decimal):
        return str(value)
    if isinstance(value, dict):
        return {k: _jsonable(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_jsonable(v) for v in value]
    return value


# Contrato da resposta do painel (spec 045), só para documentação: a view monta o dicionário com os serviços.
def _obj(title, /, **fields):
    return inline_serializer(name=title, fields=fields)


_Money = serializers.CharField


class _Named(serializers.Serializer):
    id = serializers.CharField()
    name = serializers.CharField()


class _Metrics(serializers.Serializer):
    gross = _Money()
    profit = _Money()
    count = serializers.IntegerField()
    ticket = _Money()
    margin = serializers.CharField(allow_null=True)

DashboardResponse = _obj(
    "Dashboard",
    period=_obj(
        "DashboardPeriod", key=serializers.CharField(), start=serializers.DateField(), end=serializers.DateField(),
        previous_start=serializers.DateField(), previous_end=serializers.DateField(),
    ),
    metrics=_obj(
        "DashboardSummary", current=_Metrics(), previous=_Metrics(),
        change=_obj(
            "DashboardChange", **{k: serializers.CharField(allow_null=True) for k in (
                "gross_pct", "profit_pct", "count_pct", "ticket_pct", "margin_pp")},
        ),
    ),
    monthly=serializers.ListField(child=_obj(
        "DashboardMonth", month=serializers.CharField(), gross=_Money(), profit=_Money(),
        partial=serializers.BooleanField(),
    )),
    channels=serializers.ListField(child=_obj(
        "DashboardChannel", channel=serializers.CharField(), label=serializers.CharField(), gross=_Money(),
        profit=_Money(), count=serializers.IntegerField(),
    )),
    top_products=serializers.ListField(child=_obj(
        "DashboardProduct", product_id=serializers.CharField(), name=serializers.CharField(),
        quantity=serializers.IntegerField(), gross=_Money(), profit=_Money(),
    )),
    attention=_obj(
        "DashboardAttention",
        out_of_stock=_obj("DashboardOutOfStock", count=serializers.IntegerField(),
                          items=_Named(many=True)),
        overdue=_obj("DashboardOverdue", count=serializers.IntegerField(), total=_Money(),
                     days=serializers.IntegerField()),
        supplies_zero=_obj("DashboardSuppliesZero", count=serializers.IntegerField(),
                           items=_Named(many=True)),
    ),
    today=_obj(
        "DashboardToday", cash_balance=_Money(), receivable=_Money(), stock_value=_Money(),
        business_result=_Money(), realized_profit=_Money(), has_sales=serializers.BooleanField(),
        result_parts=_obj("DashboardResultParts", manual=_Money(), supplies=_Money(), ads=_Money()),
    ),
    unclassified_count=serializers.IntegerField(),
    # None em desenvolvimento, onde não existe certificado montado
    certificate=inline_serializer(
        name="CertificateStatus", allow_null=True,
        fields={"expires_at": serializers.CharField(), "days_left": serializers.IntegerField(),
                "alert": serializers.BooleanField()},
    ),
    authorization_alerts=serializers.ListField(child=_obj(
        "AuthorizationAlert", channel=serializers.CharField(), channel_label=serializers.CharField(),
        name=serializers.CharField(), days_left=serializers.IntegerField(), expires_at=serializers.CharField(),
    )),
)


class DashboardView(APIView):
    """Painel (spec 045): período com comparação, série mensal, canais, produtos, "precisa de atenção" e a situação de
    hoje. As contas ficam em `apps.common.services.dashboard`."""

    permission_classes = [IsAuthenticated]

    @extend_schema(parameters=[DashboardQuery], responses=DashboardResponse)
    def get(self, request):
        if not request.user.has_perms(["catalog.view_product", "sales.view_sale", "finance.view_cashentry"]):
            raise PermissionDenied()
        query = DashboardQuery(data=request.query_params)
        query.is_valid(raise_exception=True)
        hoje = timezone.localdate()
        period = dashboard.period_bounds(query.validated_data["periodo"], query.validated_data.get("de"),
                                         query.validated_data.get("ate"), hoje)
        return Response(
            _jsonable(
                {
                    "period": {
                        "key": period.key,
                        "start": str(period.start),
                        "end": str(period.end),
                        "previous_start": str(period.previous_start),
                        "previous_end": str(period.previous_end),
                    },
                    "metrics": dashboard.period_summary(period),
                    "monthly": dashboard.monthly_series(hoje),
                    "channels": dashboard.by_channel(period.start, period.end),
                    "top_products": dashboard.top_products(period.start, period.end),
                    "attention": dashboard.attention(hoje),
                    "today": dashboard.today_status(),
                    "unclassified_count": unclassified_count(),
                    # None em desenvolvimento, onde não existe certificado montado
                    "certificate": estado_do_certificado(),
                    # autorização de marketplace vence calada; o painel avisa antes
                    "authorization_alerts": autorizacoes_a_vencer(),
                }
            )
        )
