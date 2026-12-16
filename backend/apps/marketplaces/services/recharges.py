"""Recargas do extrato de Ads diante do Caixa (spec 063). O vínculo é calculado na hora: lançar confere de novo, com o
canal travado, e só então grava."""

import logging
from datetime import date, timedelta
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from apps.finance.models import CashEntry
from apps.marketplaces.domain import recharges as rules
from apps.marketplaces.domain.orders import recharge_base
from apps.marketplaces.domain.records import AUTOMATIC, FREE, RECHARGE
from apps.marketplaces.models import AdsCredit, ImportBatch
from apps.marketplaces.services.channel import settings_for

logger = logging.getLogger(__name__)


def periods(channel, kind=ImportBatch.Kind.STATEMENT) -> list:
    """Períodos dos extratos já enviados, ou dos balanços."""
    summaries = ImportBatch.objects.filter(
        channel=channel, kind=kind, summary__result="imported"
    ).values_list("summary", flat=True)
    return [tuple(date.fromisoformat(day) for day in summary["period"]) for summary in summaries]


def totals(channel, start, end) -> dict:
    found = dict.fromkeys((RECHARGE, AUTOMATIC, FREE), Decimal(0))
    for kind, amount in AdsCredit.objects.filter(channel=channel, day__range=(start, end)).values_list(
        "kind", "amount"
    ):
        found[kind] += amount
    return found


def overview(config) -> dict:
    """As recargas pagas do extrato, quantas já estão no Caixa, as que faltam e os lançamentos sem recarga."""
    statements = periods(config.channel)
    sent = statements + periods(config.channel, ImportBatch.Kind.BALANCE)
    if not sent:
        return {"configured": config.ads_category_id is not None, "until": None, "count": 0, "total": Decimal(0),
                "found": 0, "missing": [], "extra": []}
    until = max(last for _, last in sent)
    recharges = list(AdsCredit.objects.filter(channel=config.channel, kind=RECHARGE))
    near = timedelta(days=rules.NEAR)
    entries = list(CashEntry.objects.filter(
        category_id=config.ads_category_id, direction="out",
        occurred_on__range=(config.counting_from, until + near),
    ).order_by("occurred_on", "created_at")) if config.ads_category_id else []
    found = rules.pair(
        [(row.pk, row.day, row.amount) for row in recharges],
        [(entry.pk, entry.occurred_on, entry.amount) for entry in entries],
    )
    used = set(found.values())
    return {
        "configured": config.ads_category_id is not None, "until": until, "count": len(recharges),
        "total": sum((row.amount for row in recharges), Decimal(0)), "found": len(found),
        "missing": [
            {"id": row.pk, "day": row.day, "amount": row.amount} for row in recharges if row.pk not in found
        ],
        "extra": [
            {"day": entry.occurred_on, "amount": entry.amount, "description": entry.description}
            for entry in entries
            if entry.pk not in used and any(
                # o balanço não mostra recarga paga por fora da conta da Shopee
                first <= entry.occurred_on <= last for first, last in statements
            )
        ],
    }


@transaction.atomic
def launch(*, channel, ids, actor) -> int:
    """Lança no Caixa as recargas escolhidas que ainda faltam; devolve quantas. A que já está lá não é repetida."""
    config = settings_for(channel, lock=True)
    if config.ads_category_id is None:
        raise ValidationError({"recharges": "Escolha antes a categoria das recargas, em Recargas de Ads no Caixa."})
    if AdsCredit.objects.filter(channel=channel, kind=RECHARGE, pk__in=ids).count() != len(set(ids)):
        raise ValidationError({"recharges": "Recarga inexistente. Atualize a tela."})
    missing = [row for row in overview(config)["missing"] if row["id"] in set(ids)]
    for row in missing:
        CashEntry.objects.create(
            direction="out", amount=row["amount"], occurred_on=row["day"], category_id=config.ads_category_id,
            description=f"Recarga de Ads {config.get_channel_display()} (extrato)", actor=actor,
        )
    logger.info("marketplace.recargas lancadas=%s", len(missing))
    return len(missing)


def evidence(channel):
    """Função que diz se o extrato mostra a recarga automática de um pedido (sim, não ou sem extrato)."""
    sent = periods(channel)
    automatic = list(AdsCredit.objects.filter(channel=channel, kind=AUTOMATIC).values_list("day", "amount"))

    def check(order):
        completed = timezone.localdate(order.completed_at) if order.completed_at else None
        return rules.explained(automatic, sent, completed, recharge_base(order.gross))

    return check
