"""Gasto com Ads importado (spec 063), lido dos relatórios em vigor."""

from collections import defaultdict
from datetime import timedelta
from decimal import Decimal

from django.db.models import Q, Sum
from django.utils import timezone

from apps.common.domain.money import money
from apps.finance.models import CashEntry
from apps.marketplaces.domain import ads as rules
from apps.marketplaces.domain.recharges import covered_until
from apps.marketplaces.domain.records import AUTOMATIC, DETAILED, FREE, GENERAL, RECHARGE
from apps.marketplaces.models import AdsReport, ChannelSettings, ListingProduct
from apps.marketplaces.services import recharges
from apps.sales.models import Sale

ZERO = Decimal(0)


def active_reports(channel) -> dict:
    """Relatórios em vigor por tipo, no formato das regras."""
    found = {GENERAL: [], DETAILED: []}
    for report in AdsReport.objects.filter(channel=channel, replaced_by__isnull=True).prefetch_related("lines"):
        own, loose = defaultdict(Decimal), {True: ZERO, False: ZERO}
        metrics = defaultdict(lambda: dict.fromkeys(rules.METRICS, ZERO))
        for line in report.lines.all():
            if line.listing_id is None:
                loose[line.campaign] += line.spend
                continue
            own[line.listing_id] += line.spend
            for name in rules.METRICS:
                metrics[line.listing_id][name] += getattr(line, name)
        found[report.kind].append(rules.Report(
            start=report.start, end=report.end, generated_on=timezone.localdate(report.generated_at),
            generated_at=report.generated_at, own=dict(own), shop=loose[True], other=loose[False],
            metrics=dict(metrics),
        ))
    return found


def product_groups(channels) -> dict:
    """Grupo de cada anúncio e produto: o gasto é do anúncio, e anúncios do mesmo produto somam."""
    by_listing = defaultdict(set)
    pairs = ListingProduct.objects.filter(listing__channel__in=channels).values_list("listing_id", "product_id")
    for listing_id, product_id in pairs:
        by_listing[listing_id].add(product_id)
    return rules.groups(by_listing)


def spend_since(channel, start, end=None) -> rules.Spend:
    reports = active_reports(channel)
    return rules.spend_between(reports[GENERAL], reports[DETAILED], start, end or timezone.localdate())


def coverage(reports, start) -> dict:
    """O que falta exportar: dias sem relatório geral, da data inicial até ontem, e dias que ainda estavam abertos
    quando o relatório foi gerado."""
    general = reports[GENERAL]
    return {
        "gaps": rules.gaps(general, start, timezone.localdate() - timedelta(days=1)),
        "last_day": max((report.last_day for report in general), default=None),
        "open_days": sorted({report.last_day for report in general if report.last_day_open}),
    }


def withheld(channel, **filters) -> Decimal:
    """Recarga de Ads tirada dos pedidos, das vendas confirmadas."""
    sales = Sale.objects.filter(channel=channel, status="confirmed", deleted_at__isnull=True, **filters)
    return sales.aggregate(total=Sum("ads_withheld"))["total"] or ZERO


def credit(config) -> dict:
    """Crédito de Ads desde a data inicial: recargas, recarga automática, crédito grátis e gasto. Com extrato desde a
    data inicial, sem buraco, os créditos saem dele, até o último dia coberto. Sem ele, do Caixa e das vendas."""
    until = covered_until(recharges.periods(config.channel), config.counting_from)
    if until:
        found = recharges.totals(config.channel, config.counting_from, until)
        return _credit(
            config, until=until, recharged=found[RECHARGE], withheld=found[AUTOMATIC], free=found[FREE],
            spent=spend_since(config.channel, config.counting_from, until).total,
        )
    recharged = ZERO
    if config.ads_category_id:
        totals = CashEntry.objects.filter(
            category_id=config.ads_category_id, occurred_on__gte=config.counting_from
        ).aggregate(out=Sum("amount", filter=Q(direction="out")), back=Sum("amount", filter=Q(direction="in")))
        recharged = (totals["out"] or ZERO) - (totals["back"] or ZERO)
    return _credit(
        config, until=None, recharged=recharged, withheld=withheld(config.channel), free=ZERO,
        spent=spend_since(config.channel, config.counting_from).total,
    )


def _credit(config, *, until, recharged, withheld, free, spent) -> dict:
    return {
        "configured": config.ads_category_id is not None, "until": until, "recharged": money(recharged),
        "withheld": money(withheld), "free": money(free), "spent": spent,
        "balance": money(recharged + withheld + free - spent),
    }


def _expense_channels():
    """Canais em que o dono disse qual é a categoria das recargas: nos outros, a recarga do Caixa é a despesa."""
    for config in ChannelSettings.objects.filter(ads_category__isnull=False, counting_from__isnull=False):
        expense = spend_since(config.channel, config.counting_from).total
        yield config, expense - withheld(config.channel, received_at__isnull=False)


def ads_expense() -> Decimal:
    """Despesa com Ads no Resultado do negócio: o gasto importado menos a recarga retida das vendas recebidas, que já
    saiu do lucro delas."""
    return sum((expense for _, expense in _expense_channels()), ZERO)


def ads_free_credit() -> Decimal:
    """Crédito grátis da Shopee (spec 073) desde a data inicial, pelos extratos de Ads: abate a despesa com Ads, porque
    o gasto pago com ele não saiu do bolso. Nunca passa da despesa do canal."""
    total = ZERO
    for config, expense in _expense_channels():
        free = recharges.totals(config.channel, config.counting_from, timezone.localdate())[FREE]
        total += max(min(free, expense), ZERO)
    return total
