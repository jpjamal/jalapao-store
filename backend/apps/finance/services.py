"""Resultado do negócio (spec 026): o lucro real das vendas mais as entradas e menos as despesas que contam."""

from decimal import Decimal

from django.db.models import Q, Sum
from django.db.models.functions import TruncMonth
from django.utils import timezone

from apps.common.domain.money import money
from apps.common.domain.months import last_months, month_key
from apps.finance.models import CashEntry


def _total(queryset) -> Decimal:
    return queryset.aggregate(total=Sum("amount"))["total"] or Decimal(0)


def manual_result() -> Decimal:
    """Entradas menos saídas dos lançamentos manuais cujas categorias contam no resultado. As categorias
    do sistema ficam de fora (venda, compra e estoque já estão no lucro real), e empréstimo, aporte e retirada
    do dono não têm a marca, então só mexem no saldo do Caixa."""
    counted = CashEntry.objects.filter(category__system_key__isnull=True, category__counts_in_result=True)
    return _total(counted.filter(direction="in")) - _total(counted.filter(direction="out"))


def supply_expense() -> Decimal:
    """Despesa com insumos: pagamentos de compra menos estornos, só das categorias de insumo com a opção
    "conta como despesa" ligada quando cada compra foi criada. A classificação histórica fica congelada."""
    paid = _total(
        CashEntry.objects.filter(supply_receipt__counts_as_expense_snapshot=True)
    )
    refunded = _total(
        CashEntry.objects.filter(
            refund_of_supply_receipt__counts_as_expense_snapshot=True,
        )
    )
    return paid - refunded


def result_parts() -> dict:
    """O que separa o lucro real do Resultado do negócio (063-C24): lançamentos manuais que contam (entradas menos
    saídas), compras de insumo que são despesa, gasto com Ads e o crédito grátis que abate esse gasto (spec 073)."""
    from apps.marketplaces.services.ads import ads_expense, ads_free_credit

    return {
        "manual": manual_result(), "supplies": supply_expense(), "ads": ads_expense(), "ads_free": ads_free_credit(),
    }


def business_result(realized_profit: Decimal, parts: dict | None = None) -> Decimal:
    parts = parts or result_parts()
    return Decimal(realized_profit) + parts["manual"] - parts["supplies"] - parts["ads"] + parts["ads_free"]


def unclassified_count() -> int:
    """Lançamentos manuais ainda em "A classificar"."""
    return CashEntry.objects.filter(category__system_key="unclassified").count()


# ---------- gráficos do Caixa (spec 053) ----------


def cash_balance() -> dict:
    """Saldo do Caixa: todas as entradas menos todas as saídas, desde o início, e o que entrou e saiu no mês corrente. É
    daqui que sai o saldo do Caixa e o da Visão geral (spec 066)."""
    today = timezone.localdate()
    month = Q(occurred_on__gte=today.replace(day=1))
    found = CashEntry.objects.aggregate(**{
        f"{prefix}{direction}": Sum("amount", filter=Q(direction=direction) & when)
        for prefix, when in (("", Q()), ("month_", month)) for direction in ("in", "out")
    })
    total = {key: money(value or 0) for key, value in found.items()}
    return {
        "balance": money(total["in"] - total["out"]), "in_total": total["in"], "out_total": total["out"],
        "month": month_key(today), "month_in": total["month_in"], "month_out": total["month_out"],
    }


def monthly_cash(hoje=None):
    """Entradas, saídas e saldo de cada um dos últimos 12 meses, pela data do lançamento; meses sem lançamento em
    zero e o mês de hoje marcado como parcial."""
    hoje = hoje or timezone.localdate()
    months = last_months(hoje, 12)
    rows = (
        CashEntry.objects.filter(occurred_on__range=(months[0], hoje))
        .annotate(month=TruncMonth("occurred_on"))
        .values("month")
        .annotate(
            in_total=Sum("amount", filter=Q(direction="in")),
            out_total=Sum("amount", filter=Q(direction="out")),
        )
    )
    found = {(r["month"].year, r["month"].month): r for r in rows}
    result = []
    for m in months:
        row = found.get((m.year, m.month), {})
        entradas = money(row.get("in_total") or 0)
        saidas = money(row.get("out_total") or 0)
        result.append({
            "month": month_key(m),
            "in_total": entradas,
            "out_total": saidas,
            "balance": money(entradas - saidas),
            "partial": (m.year, m.month) == (hoje.year, hoje.month),
        })
    return result


def outflow_by_category(start=None, end=None):
    """Saídas somadas por categoria no período (de/até opcionais, como a lista), da maior para a menor; "A
    classificar" sempre por último."""
    queryset = CashEntry.objects.filter(direction="out")
    if start:
        queryset = queryset.filter(occurred_on__gte=start)
    if end:
        queryset = queryset.filter(occurred_on__lte=end)
    rows = queryset.values("category", "category__name", "category__system_key").annotate(total=Sum("amount"))
    result = [
        {
            "category": row["category"],
            "category_name": row["category__name"],
            "total": money(row["total"]),
            "is_unclassified": row["category__system_key"] == "unclassified",
        }
        for row in rows
    ]
    result.sort(key=lambda r: (r["is_unclassified"], -r["total"], r["category_name"]))
    return result
