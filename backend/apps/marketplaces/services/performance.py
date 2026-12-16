"""Ads e lucro por período (spec 063). Só leitura: a view junta e a tela desenha.

Vendas que contam: confirmadas, não excluídas, dos marketplaces, pela data da venda. O gasto com Ads vem dos relatórios.
O lucro gravado na venda já tirou a recarga de Ads retida; aqui ela volta ("lucro antes dos Ads") e sai o gasto."""

import calendar
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from django.utils import timezone

from apps.common.domain.money import money
from apps.common.domain.months import last_months, month_key
from apps.marketplaces.domain import ads as rules
from apps.marketplaces.domain.records import DETAILED, GENERAL
from apps.marketplaces.models import CHANNELS, ChannelSettings, ListingProduct, ShopListing
from apps.marketplaces.services.ads import active_reports, coverage, credit, product_groups
from apps.sales.domain.allocation import allocate_profit
from apps.sales.models import Sale

ZERO = Decimal(0)
PARTS = ("discount", "fees", "shipping", "cost", "supplies")


def percent(part, whole):
    return (part / whole * 100).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP) if whole else None


def ratio(value, by):
    return (value / by).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP) if by else None


@dataclass
class Channel:
    """Tudo que o período precisa de um marketplace, lido uma vez."""

    code: str
    start: date | None
    reports: dict
    groups: dict
    sales: list = field(default_factory=list)

    def spend(self, start, end) -> rules.Spend:
        """Gasto do período, nunca antes da data inicial do canal."""
        if self.start is None or end < self.start:
            return rules.spend_between([], [], start, end)
        return rules.spend_between(self.reports[GENERAL], self.reports[DETAILED], max(start, self.start), end)

    def between(self, start, end) -> list:
        return [sale for sale in self.sales if start <= sale.sold_on <= end]

    def group(self, kind, pk):
        return self.groups.get((kind, pk), (kind, pk))


def _load(codes, start, end) -> list[Channel]:
    starts = dict(ChannelSettings.objects.values_list("channel", "counting_from"))
    groups = product_groups(codes)
    channels = {code: Channel(code, starts.get(code), active_reports(code), groups) for code in codes}
    sales = Sale.objects.filter(
        channel__in=codes, status="confirmed", deleted_at__isnull=True, sold_on__range=(start, end)
    ).prefetch_related("items__product")
    for sale in sales:
        channels[sale.channel].sales.append(sale)
    return list(channels.values())


def _totals(sales, spend) -> dict:
    """Para onde foi o dinheiro: `gross` = as partes + Ads + `profit_after`, no centavo (063-C15)."""
    total = {
        "orders": len(sales),
        "units": sum(item.quantity for sale in sales for item in sale.items.all()),
        "gross": sum((sale.gross for sale in sales), ZERO),
        "discount": sum((sale.discount for sale in sales), ZERO),
        "fees": sum((sale.platform_fee for sale in sales), ZERO),
        "shipping": sum((sale.shipping_cost for sale in sales), ZERO),
        "cost": sum((sale.cost_total for sale in sales), ZERO),
        "supplies": sum((sale.supplies_cost for sale in sales), ZERO),
        "withheld": sum((sale.ads_withheld for sale in sales), ZERO),
        "profit_before": sum((sale.profit + sale.ads_withheld for sale in sales), ZERO),
        "ads": spend,
    }
    total = {key: money(value) if isinstance(value, Decimal) else value for key, value in total.items()}
    total["profit_after"] = total["profit_before"] - total["ads"]
    total["ads_share"] = percent(total["ads"], total["gross"])
    total["margin_after"] = percent(total["profit_after"], total["gross"])
    return total


def _item_results(sale):
    """[(item, valor, lucro antes dos Ads)] de uma venda; a soma dos lucros é o lucro da venda mais a recarga."""
    items = list(sale.items.all())
    values = [item.unit_price * item.quantity for item in items]
    profits = allocate_profit(
        [(value, item.cost_total) for value, item in zip(values, items)], sale.profit + sale.ads_withheld
    )
    return zip(items, values, profits)


def _by_product(channels, spends) -> list:
    """Resultado por anúncio: produtos do mesmo anúncio (cores) ficam na mesma linha, porque a Shopee só informa o
    gasto do anúncio. Anúncio com gasto e sem produto definido também aparece."""
    rows = defaultdict(lambda: {
        "products": {}, "listings": {}, "units": 0, "orders": 0, "gross": ZERO, "profit_before": ZERO, "ads": ZERO,
        "clicks": ZERO, "impressions": ZERO, "ads_items": ZERO, "ads_gmv": ZERO,
    })
    names = defaultdict(dict)
    for listing_id, product_id, name in ListingProduct.objects.filter(
        listing__channel__in=[channel.code for channel in channels]
    ).values_list("listing_id", "product_id", "product__name"):
        names[listing_id][product_id] = name
    titles = dict(ShopListing.objects.filter(
        pk__in={pk for spend in spends for pk in {*spend.by_listing, *spend.metrics}}
    ).values_list("pk", "title"))
    for channel, spend in zip(channels, spends):
        for sale in channel.sales:
            counted = set()
            for item, value, profit in _item_results(sale):
                key = channel.group("product", item.product_id)
                row = rows[key]
                row["products"][item.product_id] = item.product.name
                row["units"] += item.quantity
                row["gross"] += value
                row["profit_before"] += profit
                row["orders"] += key not in counted
                counted.add(key)
        for listing_id, value in spend.by_listing.items():
            row = rows[channel.group("listing", listing_id)]
            row["ads"] += value
            row["products"].update(names.get(listing_id, {}))
            row["listings"][listing_id] = titles.get(listing_id, "")
        for listing_id, metrics in spend.metrics.items():
            row = rows[channel.group("listing", listing_id)]
            row["clicks"] += metrics["clicks"]
            row["impressions"] += metrics["impressions"]
            row["ads_items"] += metrics["items_sold"]
            row["ads_gmv"] += metrics["gmv"]
    result = []
    for row in rows.values():
        if not row["units"] and not row["ads"]:
            continue
        products = sorted(row["products"].values())
        after = row["profit_before"] - row["ads"]
        result.append({
            "name": products[0] if products else next(iter(row["listings"].values()), "Anúncio sem título"),
            "products": products, "linked": bool(products), "units": row["units"], "orders": row["orders"],
            "gross": money(row["gross"]), "profit_before": money(row["profit_before"]), "ads": money(row["ads"]),
            "profit_after": money(after), "margin_after": percent(after, row["gross"]),
            "ads_per_unit": ratio(row["ads"], row["units"]), "ads_share": percent(row["ads"], row["gross"]),
            "clicks": int(row["clicks"]), "impressions": int(row["impressions"]),
            "ads_items": int(row["ads_items"]), "ads_gmv": money(row["ads_gmv"]),
            "roas": ratio(row["ads_gmv"], row["ads"]),
        })
    return sorted(result, key=lambda row: (-row["ads"], -row["gross"], row["name"]))


def _month_end(first):
    return first.replace(day=calendar.monthrange(first.year, first.month)[1])


def _monthly(channels, hoje) -> list:
    """Evolução desde a data inicial, até 12 meses. Não depende do período escolhido."""
    starts = [channel.start for channel in channels if channel.start]
    if not starts:
        return []
    rows = []
    for first in last_months(hoje, 12):
        end = min(_month_end(first), hoje)
        if end < min(starts):
            continue
        spends = [channel.spend(first, end) for channel in channels]
        sales = [sale for channel in channels for sale in channel.between(first, end)]
        totals = _totals(sales, sum((spend.total for spend in spends), ZERO))
        rows.append({
            "month": month_key(first), "partial": end == hoje, "estimated": any(spend.estimated for spend in spends),
            **{key: totals[key] for key in ("gross", "profit_before", "ads", "profit_after")},
        })
    return rows


def performance(*, channel, start, end, hoje=None) -> dict:
    """Painel de Ads e lucro. `channel` vazio é todos os marketplaces."""
    hoje = hoje or timezone.localdate()
    codes = [channel] if channel else [code for code, _ in CHANNELS]
    loaded = _load(codes, min(start, last_months(hoje, 12)[0]), max(end, hoje))
    monthly = _monthly(loaded, hoje)
    for item in loaded:
        item.sales = item.between(start, end)
    spends = [item.spend(start, end) for item in loaded]
    labels = dict(CHANNELS)
    # o relatório de Ads e o crédito só existem no canal com importação
    configured = {config.channel: config for config in ChannelSettings.objects.filter(
        channel__in=codes, counting_from__isnull=False
    )}
    main = next((item for item in loaded if item.code in configured), None)
    missing = coverage(main.reports, max(start, main.start)) if main else {"gaps": [], "last_day": None, "open_days": []}
    return {
        "start": start, "end": end, "counting_from": main.start if main else None,
        "totals": _totals(
            [sale for item in loaded for sale in item.sales], sum((spend.total for spend in spends), ZERO)
        ),
        "unallocated": sum((spend.unallocated for spend in spends), ZERO),
        "estimated": any(spend.estimated for spend in spends),
        "monthly": monthly,
        "channels": [
            {"channel": item.code, "label": labels[item.code], **_totals(item.sales, spend.total)}
            for item, spend in zip(loaded, spends)
        ],
        "products": _by_product(loaded, spends),
        "coverage": {
            "gaps": [[first, min(last, end)] for first, last in missing["gaps"] if first <= end],
            "last_day": missing["last_day"],
            "open_days": [day for day in missing["open_days"] if start <= day <= end],
        },
        "credit": credit(configured[main.code]) if main else None,
    }


def estimated_ads(sales) -> dict:
    """Ads estimado de cada pedido da loja: gasto dos anúncios do produto no mês ÷ unidades vendidas no mês × unidades do
    pedido. É estimativa porque a Shopee não informa o gasto por pedido. Devolve {pedido da loja: (Ads, lucro após Ads)};
    mês sem relatório fica de fora, porque "não sei" não é zero (065-C4)."""
    marketplaces = dict(CHANNELS)
    counted = [sale for sale in sales if sale and sale.status == "confirmed" and sale.channel in marketplaces]
    if not counted:
        return {}
    days = [sale.sold_on for sale in counted]
    codes = sorted({sale.channel for sale in counted})
    channels = {found.code: found for found in _load(codes, min(days).replace(day=1), _month_end(max(days)))}
    months, result = {}, {}
    for sale in counted:
        channel, month = channels[sale.channel], sale.sold_on.replace(day=1)
        if (sale.channel, month) not in months:
            months[sale.channel, month] = _ads_per_unit(channel, month)
        costs = months[sale.channel, month]
        if costs is not None:
            ads = money(sum(
                (costs.get(channel.group("product", item.product_id), ZERO) * item.quantity for item in sale.items.all()),
                ZERO,
            ))
            # a recarga retida é crédito que volta; o gasto é que é custo
            result[sale.pk] = (ads, sale.profit + sale.ads_withheld - ads)
    return result


def _ads_per_unit(channel, month) -> dict | None:
    """Gasto com Ads por unidade vendida no mês, por grupo de anúncios. `None`: mês sem relatório."""
    spend = channel.spend(month, _month_end(month))
    if not spend.has_data:
        return None
    cost, units = defaultdict(Decimal), defaultdict(int)
    for listing_id, value in spend.by_listing.items():
        cost[channel.group("listing", listing_id)] += value
    for sale in channel.between(month, _month_end(month)):
        for item in sale.items.all():
            units[channel.group("product", item.product_id)] += item.quantity
    return {key: cost[key] / quantity for key, quantity in units.items()}
