"""A receber e já pago (spec 067): totais do filtro e os últimos 12 meses."""

from django.db.models import Count, Q, Sum
from django.db.models.functions import TruncMonth

from apps.common.domain.money import money
from apps.common.domain.months import last_months, month_key
from apps.sales.models import Sale

DELIVERED, ON_THE_WAY, OTHER = "delivered", "on_the_way", "other"
# situação do pedido importado → etapa; pedido digitado à mão, sem importação, fica em `other`
STAGES = {"delivered": DELIVERED, "completed": DELIVERED, "shipped": ON_THE_WAY}
PENDING = Q(received_at__isnull=True)


def _sums(queryset) -> dict:
    found = queryset.aggregate(
        received=Sum("net", filter=~PENDING), pending=Sum("net", filter=PENDING),
        received_count=Count("id", filter=~PENDING), pending_count=Count("id", filter=PENDING),
    )
    received, pending = money(found["received"] or 0), money(found["pending"] or 0)
    return {**found, "received": received, "pending": pending, "total": money(received + pending)}


def _in_month(field, month):
    return {f"{field}__year": month.year, f"{field}__month": month.month}


def _by_month(queryset, field, **sums) -> dict:
    rows = queryset.annotate(month=TruncMonth(field)).values("month").annotate(**sums).order_by("month")
    return {month_key(row["month"]): row for row in rows}


def receivables(*, channel, month, today) -> dict:
    """`month`: primeiro dia do mês do pedido, ou nulo para todos. O que entrou usa a data do pagamento: no mês
    escolhido ou, sem escolha, no mês de hoje. Os gráficos só seguem o canal."""
    sales = Sale.objects.filter(status="confirmed", deleted_at__isnull=True)
    if channel:
        sales = sales.filter(channel=channel)
    chosen = sales.filter(**_in_month("sold_on", month)) if month else sales
    stages = {}
    for row in chosen.filter(PENDING).values("marketplace_order__status").annotate(
        count=Count("id"), total=Sum("net")
    ).order_by():
        stage = stages.setdefault(STAGES.get(row["marketplace_order__status"], OTHER), {"count": 0, "total": 0})
        stage["count"] += row["count"]
        stage["total"] += row["total"]
    shown = last_months(today, 12)
    ordered = _by_month(
        sales.filter(sold_on__gte=shown[0]), "sold_on", received=Sum("net", filter=~PENDING),
        pending=Sum("net", filter=PENDING),
    )
    paid = _by_month(sales.filter(received_on__gte=shown[0]), "received_on", came_in=Sum("net"))
    cash_month = month or today.replace(day=1)
    came_in = sales.filter(**_in_month("received_on", cash_month)).aggregate(total=Sum("net"))["total"]
    return {
        **_sums(chosen),
        "stages": [
            {"stage": key, "count": stages[key]["count"], "total": money(stages[key]["total"])}
            for key in (DELIVERED, ON_THE_WAY, OTHER) if key in stages
        ],
        "came_in": money(came_in or 0),
        "came_in_month": month_key(cash_month),
        "months": [month_key(day) for day in sales.dates("sold_on", "month", order="DESC")],
        "monthly": [
            {
                "month": key, "partial": key == month_key(today),
                "received": money(ordered.get(key, {}).get("received") or 0),
                "pending": money(ordered.get(key, {}).get("pending") or 0),
                "came_in": money(paid.get(key, {}).get("came_in") or 0),
            }
            for key in map(month_key, shown)
        ],
    }
