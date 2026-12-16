"""Pagamentos do balanço diante dos pedidos da loja (spec 067). Recebido é o que o marketplace pagou: aqui se vê o que
falta marcar, o que está com data ou valor diferente e o que foi marcado sem pagamento. Só muda por comando do dono."""

import logging
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from apps.common.domain.money import CENTAVO
from apps.marketplaces.domain.recharges import covered_until
from apps.marketplaces.models import ImportBatch, MarketplaceOrder, OrderPayment
from apps.marketplaces.services.matching import is_live, numbers_of, sales_by_number
from apps.marketplaces.services.recharges import evidence, periods
from apps.sales.models import Sale
from apps.sales.services import receipt_day, settle_sale, undo_receipt

logger = logging.getLogger(__name__)

RECEIVE, FIX, REOPEN = ACTIONS = ("receive", "fix", "reopen")
MAX_SALES = 100


@dataclass
class Paid:
    day: date
    amount: Decimal


@dataclass
class Found:
    """O que o balanço diz de um pedido da loja. Sem `action`, está certo; com `problem`, o dono precisa olhar."""

    action: str = ""
    paid: Paid | None = None
    keep_withheld: bool = True
    problem: str = ""


def _paid(channel) -> dict:
    """Número do pedido → soma paga e o dia do primeiro pagamento."""
    found = {}
    rows = OrderPayment.objects.filter(channel=channel).order_by("moment")
    for order_id, moment, amount in rows.values_list("order_id", "moment", "amount"):
        if order_id in found:
            found[order_id].amount += amount
        else:
            found[order_id] = Paid(timezone.localdate(moment), amount)
    return found


def _order_of(sale):
    return getattr(sale, "marketplace_order", None)


def _ids(sale) -> list:
    order = _order_of(sale)
    return ([order.order_id] if order else []) + sorted(numbers_of(sale))


class Balance:
    """O balanço do canal, lido uma vez, e o diagnóstico de cada pedido da loja."""

    def __init__(self, channel):
        self.channel = channel
        self.periods = periods(channel, ImportBatch.Kind.BALANCE)
        self.paid = _paid(channel)
        self.withheld = evidence(channel)

    def sales(self, **filters):
        return Sale.objects.filter(
            channel=self.channel, status="confirmed", deleted_at__isnull=True, **filters
        ).select_related("label", "marketplace_order").order_by("sold_on", "created_at")

    def look(self, sale) -> Found:
        paid = next((self.paid[number] for number in _ids(sale) if number in self.paid), None)
        if paid is None:
            return Found(REOPEN if self._should_have_paid(sale) else "")
        order = _order_of(sale)
        # recarga de Ads que nem o extrato nem o pagamento confirmam não existiu
        keep = not sale.ads_withheld or (
            paid.amount <= sale.net + CENTAVO and (order is None or self.withheld(order) is not False)
        )
        if keep and sale.received_at and receipt_day(sale) == paid.day and sale.net == paid.amount:
            return Found(paid=paid)
        limit = sale.gross - sale.discount - sale.shipping_cost - (sale.ads_withheld if keep else 0)
        problem = ""
        if paid.amount <= 0:
            problem = "O balanço mostra mais desconto do que pagamento. Veja se houve devolução."
        elif paid.amount > limit:
            problem = "A Shopee pagou mais do que o valor do pedido. Confira o valor bruto e os produtos dele."
        elif paid.day < sale.sold_on:
            problem = "O pagamento é de antes da data do pedido. Corrija a data do pedido."
        action = "" if problem else FIX if sale.received_at else RECEIVE
        return Found(action=action, paid=paid, keep_withheld=keep, problem=problem)

    def _should_have_paid(self, sale) -> bool:
        """Marcado como recebido, mas sem pagamento, com todos os dias do pedido até o recebimento cobertos."""
        if not sale.received_at or not _ids(sale):
            return False
        until = covered_until(self.periods, sale.sold_on)
        return until is not None and receipt_day(sale) <= until


def _row(sale, found) -> dict:
    paid = found.paid
    return {
        "sale": sale.pk, "order_id": _ids(sale)[0], "action": found.action, "sold_on": sale.sold_on, "net": sale.net,
        "received_on": receipt_day(sale) if sale.received_at else None, "paid_on": paid.day if paid else None,
        "paid": paid.amount if paid else None, "difference": paid.amount - sale.net if paid else None,
        "message": found.problem,
    }


def overview(channel) -> dict:
    balance = Balance(channel)
    result = {"until": max((last for _, last in balance.periods), default=None), "settled": 0,
              RECEIVE: [], FIX: [], REOPEN: [], "problems": [], "unknown": []}
    if not balance.periods:
        return result
    known = set()
    for sale in balance.sales():
        known.update(_ids(sale))
        found = balance.look(sale)
        if found.action or found.problem:
            result[found.action or "problems"].append(_row(sale, found))
        elif found.paid:
            result["settled"] += 1
    rest = {number: paid for number, paid in balance.paid.items() if number not in known}
    gone = {number for number, sale in sales_by_number(rest).items() if not is_live(sale)}
    pending = set(MarketplaceOrder.objects.filter(
        channel=channel, order_id__in=rest, sale__isnull=True
    ).values_list("order_id", flat=True))
    result["unknown"] = [
        {"order_id": number, "paid_on": paid.day, "paid": paid.amount,
         "reason": "cancelled" if number in gone else "pending" if number in pending else "missing"}
        for number, paid in rest.items()
    ]
    return result


def apply(*, channel, choices, actor) -> dict:
    """Aplica o que a tela mostrou. Cada pedido é uma transação, com o diagnóstico refeito depois de travado: o que
    mudou nesse meio tempo volta com o motivo, e o que já está certo não se repete."""
    balance = Balance(channel)
    result = {"applied": 0, "failed": []}
    for choice in choices:
        sale = None
        try:
            with transaction.atomic():
                Sale.objects.select_for_update().filter(pk=choice["sale"]).first()
                sale = balance.sales(pk=choice["sale"]).first()
                result["applied"] += _apply_one(balance, sale, choice["action"], actor)
        except ValidationError as exc:
            number = next(iter(_ids(sale)), "") if sale else ""
            result["failed"].append({"order_id": number or "sem número", "message": " ".join(exc.messages)})
    logger.info("marketplace.pagamentos aplicados=%s falhas=%s", result["applied"], len(result["failed"]))
    return result


def _apply_one(balance, sale, action, actor) -> int:
    """1 se mudou o pedido, 0 se ele já estava certo."""
    if sale is None:
        raise ValidationError("Este pedido foi cancelado ou excluído. Atualize a tela.")
    found = balance.look(sale)
    if not found.action and not found.problem:
        return 0
    if found.action != action:
        raise ValidationError(found.problem or "Este pedido mudou. Atualize a tela.")
    if action == REOPEN:
        undo_receipt(sale_id=sale.pk, actor=actor)
    else:
        settle_sale(sale_id=sale.pk, amount=found.paid.amount, paid_on=found.paid.day,
                    keep_withheld=found.keep_withheld, actor=actor)
    return 1
