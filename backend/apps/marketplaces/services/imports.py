"""Recebe um arquivo da Shopee e guarda o que ele informa (spec 063). Nada aqui cria venda, baixa estoque ou mexe no
Caixa: isso é da conferência (`services/orders.py`), por comando do dono."""

import hashlib
import logging
from collections import Counter

from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from apps.common.domain.money import money
from apps.marketplaces.domain import ads as ads_rules
from apps.marketplaces.domain.orders import CANCELLED, RETURNED, is_older
from apps.marketplaces.domain.records import AUTOMATIC, DETAILED, FREE, RECHARGE, FileError
from apps.marketplaces.infrastructure.shopee import read_file
from apps.marketplaces.models import (
    AdsCredit,
    AdsReport,
    AdsSpend,
    ImportBatch,
    MarketplaceOrder,
    MarketplaceOrderLine,
    OrderPayment,
)
from apps.marketplaces.services import links
from apps.marketplaces.services.channel import SHOPEE, ensure_start, settings_for
from apps.marketplaces.services.matching import sales_by_number, sales_to_learn_from

logger = logging.getLogger(__name__)

ORDER_FIELDS = (
    "status", "status_label", "cancel_reason", "return_label", "paid_at", "completed_at", "gross", "seller_discount",
    "commission", "service_fee", "transaction_fee", "easy_return_fee", "return_shipping", "net", "commission_net", "service_fee_net",
    "marketplace_discount", "buyer_shipping", "buyer_total",
)


def _day(value):
    return value.strftime("%d/%m/%Y")


def import_file(*, name, content, actor, expect=()):
    """Lê e grava o arquivo. Erro de leitura vira mensagem para o dono e não grava nada. `expect`: os tipos aceitos no
    bloco onde o arquivo foi enviado (spec 071); outro tipo é recusado sem gravar."""
    try:
        kind, record = read_file(content)
    except FileError as exc:
        raise ValidationError({"file": str(exc)}) from exc
    found = record.kind if kind == "ads" else kind
    if expect and found not in expect:
        label = ImportBatch.Kind(found).label
        raise ValidationError({"file": f"Este arquivo é de {label}. Envie no bloco certo ou em “Enviar tudo de uma vez”."})
    with transaction.atomic():
        config = settings_for(SHOPEE, lock=True)
        batch = ImportBatch(
            channel=config.channel, kind=record.kind if kind == "ads" else kind,
            file_name=name[:200], sha256=hashlib.sha256(content).hexdigest(), actor=actor,
        )
        SAVERS[kind](config, record, batch)
    # só contagens: nem número de pedido, nem nome de arquivo
    logger.info("marketplace.importado tipo=%s lote=%s", batch.kind, batch.pk)
    return batch


def _save_orders(config, parsed, batch):
    if not parsed.orders:
        raise ValidationError({"file": " ".join(parsed.problems[:5])})
    days = [timezone.localdate(record.created_at) for record in parsed.orders]
    numbers = [record.order_id for record in parsed.orders]
    start = ensure_start(config, min(days))
    batch.save()
    known = {
        order.order_id: order
        # travados: aplicar ao mesmo tempo não pode ter o vínculo com a venda apagado por esta leitura
        for order in MarketplaceOrder.objects.select_for_update().filter(channel=config.channel, order_id__in=numbers)
    }
    registered = sales_by_number(numbers)
    count = dict.fromkeys(("new", "updated", "unchanged", "before_start", "older"), 0)
    for record, created_on in zip(parsed.orders, days):
        order = known.get(record.order_id)
        # pedido anterior à data inicial só interessa se a venda dele já está cadastrada
        if order is None and created_on < start and record.order_id not in registered:
            count["before_start"] += 1
        else:
            count[_save_order(order, record, batch)] += 1
    # as vendas do dono primeiro: elas valem mais que o SKU escrito no anúncio (064-C5)
    learned = links.learn(config.channel, sales_to_learn_from(config.channel))
    by_sku = links.learn_from_sku(config.channel)
    batch.summary = {
        "result": "imported", "period": [str(min(days)), str(max(days))], "start": str(start),
        "orders": len(parsed.orders), **count, "learned": learned, "by_sku": by_sku,
        "problems": list(parsed.problems[:20]),
    }
    batch.save(update_fields=["summary", "updated_at"])


def _only_easy_return_fee_appeared(order, record) -> bool:
    return (
        order.sale_id is not None and order.checked_net is not None and order.checked_net == order.net
        and not order.easy_return_fee and record.easy_return_fee > 0
        and record.net == order.net - record.easy_return_fee
    )


def _save_order(order, record, batch) -> str:
    """Cria ou atualiza um pedido; devolve em que contagem ele entra."""
    if order is not None and is_older(record.status, order.status):
        return "older"
    values = {field: getattr(record, field) for field in ORDER_FIELDS}
    if order is None:
        result = "new"
        order = MarketplaceOrder(channel=batch.channel, order_id=record.order_id, ordered_at=record.created_at)
    elif all(getattr(order, field) == value for field, value in values.items()):
        return "unchanged"
    else:
        result = "updated"
        order.lines.all().delete()
        if record.status != order.status and record.status in (CANCELLED, RETURNED):
            order.checked_net = None  # volta para a conferência: a venda pode ter de ser cancelada
        elif _only_easy_return_fee_appeared(order, record):
            # pedido já conferido antes de o sistema ler a Devolução Fácil: o líquido cai só pela taxa e continua
            # conferido; o valor certo entra quando o balanço for confirmado
            order.checked_net = record.net
    for field, value in values.items():
        setattr(order, field, value)
    order.batch = batch
    order.save()
    MarketplaceOrderLine.objects.bulk_create([
        MarketplaceOrderLine(
            order=order, listing=links.listing_for(channel=batch.channel, title=line.title), position=position,
            title=line.title, variation=line.variation, sku=line.sku, unit_price=line.unit_price,
            quantity=line.quantity, returned_quantity=line.returned_quantity, subtotal=line.subtotal,
        )
        for position, line in enumerate(record.lines)
    ])
    return result


def _same_shop(config, record):
    if config.shop_id and config.shop_id != record.shop_id:
        raise ValidationError({"file": "Este relatório é de outra loja da Shopee."})


def _remember_shop(config, record):
    if not config.shop_id:
        config.shop_id = record.shop_id
        config.save(update_fields=["shop_id", "updated_at"])


def _new_credits(config, rows, batch) -> list:
    """Os créditos que ainda não se conhece. A mesma recarga vem no extrato e no balanço e conta uma vez."""
    known = set(AdsCredit.objects.filter(
        channel=config.channel, day__in={row.day for row in rows}
    ).values_list("day", "kind", "amount", "position"))
    seen, new = Counter(), []
    for row in rows:
        key = (row.day, row.kind, row.amount)
        if (*key, seen[key]) not in known:
            new.append(AdsCredit(
                channel=config.channel, day=row.day, kind=row.kind, amount=row.amount, position=seen[key], batch=batch
            ))
        seen[key] += 1
    return new


def _save_balance(config, record, batch):
    """Guarda os pagamentos e as recargas do balanço (spec 067). Pagamento de pedido antigo também fica: é a conferência
    que diz se ele é da loja."""
    start = ensure_start(config, record.start)
    rows = [row for row in record.recharges if row.day >= start]
    known = set(OrderPayment.objects.filter(
        channel=config.channel, order_id__in={row.order_id for row in record.payments}
    ).values_list("order_id", "moment", "kind", "amount"))
    payments = [row for row in record.payments if (row.order_id, row.moment, row.kind, row.amount) not in known]
    credits = _new_credits(config, rows, batch)
    batch.summary = {
        "result": "imported", "period": [str(record.start), str(record.end)], "start": str(start),
        "orders": len({row.order_id for row in record.payments}),
        "paid": str(money(sum((row.amount for row in record.payments), 0))),
        "recharged": str(money(sum((row.amount for row in rows), 0))), "withdrawn": str(money(record.withdrawn)),
        "new": len(payments) + len(credits), "problems": [text for _, text in record.problems][:20],
    }
    batch.save()
    OrderPayment.objects.bulk_create([
        OrderPayment(channel=config.channel, order_id=row.order_id, moment=row.moment, kind=row.kind,
                     amount=row.amount, batch=batch)
        for row in payments
    ])
    AdsCredit.objects.bulk_create(credits)


def _save_statement(config, record, batch):
    """Guarda os créditos que ainda não se conhece. Nunca apaga: um extrato antigo do mesmo dia só tem menos."""
    _same_shop(config, record)
    start = ensure_start(config, record.start)
    rows = [row for row in record.credits if row.day >= start]
    spend = [amount for day, amount in record.spend if day >= start]
    problems = [text for day, text in record.problems if day >= start]
    total = {kind: sum((row.amount for row in rows if row.kind == kind), 0) for kind in (RECHARGE, AUTOMATIC, FREE)}
    new = _new_credits(config, rows, batch)
    batch.summary = {
        "result": "before_start" if record.end < start else "imported", "period": [str(record.start), str(record.end)],
        "start": str(start), "recharged": str(money(total[RECHARGE])), "automatic": str(money(total[AUTOMATIC])),
        "free": str(money(total[FREE])), "spend": str(money(sum(spend, 0))), "new": len(new),
        "before_start": len(record.credits) + len(record.spend) - len(rows) - len(spend), "problems": problems[:20],
    }
    batch.save()
    AdsCredit.objects.bulk_create(new)
    if record.end >= start:
        _remember_shop(config, record)


def _save_ads(config, record, batch):
    _same_shop(config, record)
    start = ensure_start(config, record.start)
    # no detalhado a linha da loja já é a soma dos anúncios
    counted = [row for row in record.rows if not row.item_id] if record.kind == DETAILED else record.rows
    generated_on = timezone.localdate(record.generated_at)
    batch.summary = {
        "result": "imported", "period": [str(record.start), str(record.end)], "start": str(start),
        "spend": str(sum(row.spend for row in counted)), "listings": sum(1 for row in record.rows if row.item_id),
        "replaced": [], "open_day": str(min(record.end, generated_on)) if generated_on <= record.end else None,
    }
    current = AdsReport.objects.select_related("batch").filter(
        channel=config.channel, kind=record.kind, replaced_by__isnull=True
    )
    if record.end < start:
        batch.summary["result"] = "before_start"
    elif any(report.batch.sha256 == batch.sha256 for report in current):
        batch.summary["result"] = "repeated"
    if batch.summary["result"] != "imported":
        batch.save()
        return
    replaced = [report for report in current if _replaces(record, report)]
    batch.summary["replaced"] = [[str(report.start), str(report.end)] for report in replaced]
    batch.save()
    _remember_shop(config, record)
    report = AdsReport.objects.create(
        channel=config.channel, kind=record.kind, start=record.start, end=record.end,
        generated_at=record.generated_at, batch=batch,
    )
    AdsReport.objects.filter(pk__in=[old.pk for old in replaced]).update(
        replaced_by=report, updated_at=timezone.now()
    )
    AdsSpend.objects.bulk_create([
        AdsSpend(
            report=report, impressions=row.impressions, clicks=row.clicks, conversions=row.conversions,
            items_sold=row.items_sold, gmv=row.gmv, spend=row.spend,
            listing=links.listing_for(channel=config.channel, title=row.title, item_id=row.item_id)
            if row.item_id else None, campaign=row.campaign,
        )
        for row in record.rows
    ])


def _replaces(record, report) -> bool:
    """O arquivo novo toma o lugar deste relatório? Recusa o que contaria o mesmo dia duas vezes."""
    # relatório gerado antes do fim do período só vale até o dia em que foi gerado
    last, new_last = (
        max(r.start, min(r.end, timezone.localdate(r.generated_at))) for r in (report, record)
    )
    period = f"{_day(report.start)} a {_day(last)}"
    relation = ads_rules.relation(record.start, new_last, report.start, last)
    if relation == ads_rules.SEPARATE:
        return False
    if relation == ads_rules.COVERED:
        raise ValidationError({
            "file": f"Este período já está no relatório de {period}. Para atualizar, exporte de {_day(report.start)} "
            "até ontem."
        })
    if relation == ads_rules.PARTIAL:
        raise ValidationError({
            "file": f"O período cruza só uma parte do relatório de {period} e contaria dias em dobro. Exporte a partir "
            f"de {_day(min(report.start, record.start))}, ou só os dias que faltam."
        })
    if record.generated_at < report.generated_at:
        raise ValidationError({"file": f"Já existe um relatório mais novo de {period}. Nada foi alterado."})
    return True


SAVERS = {"orders": _save_orders, "ads": _save_ads, "statement": _save_statement, "balance": _save_balance}
