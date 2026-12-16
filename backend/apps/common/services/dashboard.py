"""Contas do painel (spec 045). Tudo aqui é leitura; a view só junta e a tela só desenha.

Vendas que contam: confirmadas, não excluídas, pela **data da venda** (`sold_on`, specs 042 e 044). `hoje` entra como
parâmetro para os testes usarem datas fixas."""

from dataclasses import dataclass
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal

from django.db.models import Count, Q, Sum
from django.db.models.functions import TruncMonth

from apps.catalog.models import PrintingComponent, PrintingFilament, Product
from apps.common.domain.money import money
from apps.finance.models import CashEntry
from apps.finance.services import business_result, result_parts
from apps.sales.domain.allocation import allocate_profit
from apps.sales.models import Sale, SaleItem
from apps.supplies.models import ProductSupply, Supply
from apps.common.domain.months import last_months

PERIODS = ("mes", "mes_passado", "30d", "ano", "personalizado")
MAX_DAYS = 3 * 366  # período personalizado de no máximo 3 anos, para não virar consulta pesada
OVERDUE_DAYS = 15
ATTENTION_ITEMS = 5
ZERO = Decimal("0")


@dataclass(frozen=True)
class Period:
    key: str
    start: date
    end: date
    previous_start: date
    previous_end: date


def period_bounds(key, de, ate, hoje) -> Period:
    """Início e fim do período e do anterior **do mesmo tamanho**, que termina no dia antes do início."""
    if key == "mes":
        start, end = hoje.replace(day=1), hoje
    elif key == "mes_passado":
        end = hoje.replace(day=1) - timedelta(days=1)
        start = end.replace(day=1)
    elif key == "30d":
        start, end = hoje - timedelta(days=29), hoje
    elif key == "ano":
        start, end = hoje.replace(month=1, day=1), hoje
    elif key == "personalizado":
        start, end = de, ate
    else:
        raise ValueError(key)
    size = (end - start).days + 1
    previous_end = start - timedelta(days=1)
    return Period(key, start, end, previous_end - timedelta(days=size - 1), previous_end)


def _sales(start, end):
    return Sale.objects.filter(status="confirmed", deleted_at__isnull=True, sold_on__range=(start, end))


def _pct(value):
    return value.quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)


def period_metrics(start, end):
    """Faturamento (bruto), lucro previsto, quantidade, ticket médio e margem (%; `None` sem faturamento)."""
    totals = _sales(start, end).aggregate(gross=Sum("gross"), profit=Sum("profit"), count=Count("id"))
    gross, profit, count = money(totals["gross"] or ZERO), money(totals["profit"] or ZERO), totals["count"]
    return {
        "gross": gross,
        "profit": profit,
        "count": count,
        "ticket": (gross / count).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP) if count else ZERO,
        "margin": _pct(profit / gross * 100) if gross else None,
    }


def _change(current, previous):
    """Variação em % sobre o anterior; `None` quando o anterior é zero (sem base de comparação)."""
    return _pct((Decimal(current) - Decimal(previous)) / Decimal(previous) * 100) if previous else None


def period_summary(period: Period):
    current = period_metrics(period.start, period.end)
    previous = period_metrics(period.previous_start, period.previous_end)
    both_margins = current["margin"] is not None and previous["margin"] is not None
    return {
        "current": current,
        "previous": previous,
        "change": {
            "gross_pct": _change(current["gross"], previous["gross"]),
            "profit_pct": _change(current["profit"], previous["profit"]) if previous["profit"] > 0 else None,
            "count_pct": _change(current["count"], previous["count"]),
            "ticket_pct": _change(current["ticket"], previous["ticket"]),
            # variação de percentual é em pontos percentuais (p.p.)
            "margin_pp": current["margin"] - previous["margin"] if both_margins else None,
        },
    }


def monthly_series(hoje):
    """Faturamento e lucro dos últimos 12 meses (independe do período escolhido), com os meses sem venda em zero.
    O mês atual vem marcado como parcial."""
    months = last_months(hoje, 12)
    rows = (
        _sales(months[0], hoje)
        .annotate(month=TruncMonth("sold_on"))
        .values("month")
        .annotate(gross=Sum("gross"), profit=Sum("profit"))
    )
    found = {(r["month"].year, r["month"].month): r for r in rows}
    return [
        {
            "month": f"{m.year}-{m.month:02d}",
            "gross": money(found.get((m.year, m.month), {}).get("gross") or ZERO),
            "profit": money(found.get((m.year, m.month), {}).get("profit") or ZERO),
            "partial": (m.year, m.month) == (hoje.year, hoje.month),
        }
        for m in months
    ]


def by_channel(start, end):
    labels = dict(Sale.Channel.choices)
    rows = (
        _sales(start, end).values("channel")
        .annotate(gross=Sum("gross"), profit=Sum("profit"), count=Count("id"))
        .order_by("-gross", "channel")
    )
    return [
        {**r, "gross": money(r["gross"]), "profit": money(r["profit"]), "label": labels.get(r["channel"], r["channel"])}
        for r in rows
    ]


def top_products(start, end, limit=10):
    """Produtos de maior faturamento no período. O faturamento é preço × quantidade; o lucro é o **lucro gravado na
    venda** (já sem desconto, taxa, frete e embalagem), dividido entre os itens pelo valor de cada um quando a venda
    tem mais de um produto (spec 056, `sales/domain/allocation.py`)."""
    items = (
        SaleItem.objects.filter(
            sale__status="confirmed", sale__deleted_at__isnull=True, sale__sold_on__range=(start, end)
        )
        .order_by("sale_id", "id")
        .values_list("sale_id", "sale__profit", "product_id", "product__name", "quantity", "unit_price", "cost_total")
    )
    by_sale = {}
    for sale_id, sale_profit, product_id, name, quantity, unit_price, cost in items:
        by_sale.setdefault(sale_id, (sale_profit, []))[1].append((product_id, name, quantity, unit_price * quantity, cost))
    products = {}
    for sale_profit, lines in by_sale.values():
        profits = allocate_profit([(value, cost) for *_, value, cost in lines], sale_profit)
        for (product_id, name, quantity, value, _), profit in zip(lines, profits):
            row = products.setdefault(product_id, {"name": name, "quantity": 0, "gross": ZERO, "profit": ZERO})
            row["quantity"] += quantity
            row["gross"] += value
            row["profit"] += profit
    ranked = sorted(products.items(), key=lambda kv: (-kv[1]["gross"], kv[1]["name"]))[:limit]
    return [
        {
            "product_id": str(product_id),
            "name": row["name"],
            "quantity": row["quantity"],
            "gross": money(row["gross"]),
            "profit": money(row["profit"]),
        }
        for product_id, row in ranked
    ]


def attention(hoje):
    """O que precisa de atenção agora: produto ativo sem estoque, venda a receber há mais de 15 dias e insumo
    zerado que está em uso (embalagem padrão, componente ou filamento de produto ativo)."""
    empty = Product.objects.filter(active=True).filter(Q(stock__isnull=True) | Q(stock__quantity=0)).order_by("name")
    overdue = Sale.objects.filter(
        status="confirmed", deleted_at__isnull=True, received_at__isnull=True,
        sold_on__lt=hoje - timedelta(days=OVERDUE_DAYS),
    ).aggregate(count=Count("id"), total=Sum("net"))
    in_use = (
        set(ProductSupply.objects.filter(product__active=True).values_list("supply_id", flat=True))
        | set(PrintingComponent.objects.filter(profile__product__active=True).values_list("supply_id", flat=True))
        | set(PrintingFilament.objects.filter(profile__product__active=True).values_list("filament_id", flat=True))
    )
    zero = Supply.objects.filter(active=True, id__in=in_use).filter(
        Q(stock__isnull=True) | Q(stock__quantity=0)
    ).order_by("name")
    return {
        "out_of_stock": {
            "count": empty.count(),
            "items": [{"id": str(p.id), "name": p.name} for p in empty[:ATTENTION_ITEMS]],
        },
        "overdue": {"count": overdue["count"], "total": money(overdue["total"] or ZERO), "days": OVERDUE_DAYS},
        "supplies_zero": {
            "count": zero.count(),
            "items": [{"id": str(s.id), "name": s.name} for s in zero[:ATTENTION_ITEMS]],
        },
    }


def today_status():
    """Situação de hoje, acumulada desde o início (as mesmas regras de antes da spec 045)."""
    sales = Sale.objects.filter(status="confirmed", deleted_at__isnull=True)
    realized_profit = sales.filter(received_at__isnull=False).aggregate(total=Sum("profit"))["total"] or ZERO
    parts = result_parts()
    cash = dict(CashEntry.objects.values_list("direction").annotate(total=Sum("amount")))
    return {
        "cash_balance": money(cash.get("in", ZERO) - cash.get("out", ZERO)),
        "receivable": money(sales.filter(received_at__isnull=True).aggregate(total=Sum("net"))["total"] or ZERO),
        "stock_value": money(Product.objects.aggregate(value=Sum("stock__value"))["value"] or ZERO),
        "business_result": money(business_result(realized_profit, parts)),
        "result_parts": {key: money(value) for key, value in parts.items()},
        "realized_profit": money(realized_profit),
        "has_sales": sales.exists(),
    }
