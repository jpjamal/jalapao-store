"""Balanço da conta da Shopee (`my_balance_transaction_report….xlsx`, spec 067): pagamentos, recargas e saques.

O nome de usuário do topo e o saldo da conta nunca saem do arquivo."""

import re
from datetime import datetime
from decimal import Decimal
from itertools import islice

from django.utils import timezone

from apps.marketplaces.domain.records import RECHARGE, BalanceRecord, CreditRow, FileError, PaymentRow
from apps.marketplaces.domain.text import plain
from apps.marketplaces.infrastructure.shopee.orders_file import MAX_ROWS, _money, _rows

DETAILS = "detalhes da transacao"
TOP = 40
COLUMNS = {
    "moment": "Data", "kind": "Tipo de transação", "description": "Descrição", "order_id": "ID do pedido",
    "amount": "Valor", "status": "Status",
}
BROKEN = "Balanço incompleto ou alterado. Baixe de novo na Shopee e envie sem abrir no Excel."


def _first(row) -> str:
    return plain(row[0]) if row else ""


def is_balance(content: bytes) -> bool:
    return any(_first(row) == DETAILS for row in islice(_rows(content), TOP))


def _meta(top, name):
    """Primeiro valor preenchido da linha do topo que começa com `name`."""
    row = next((row for row in top if _first(row) == name), ())
    filled = [cell for cell in row[1:] if cell not in (None, "")]
    if not filled:
        raise FileError(BROKEN)
    return filled[0]


def _moment(value):
    try:
        return timezone.make_aware(datetime.strptime(str(value).strip()[:19], "%Y-%m-%d %H:%M:%S"))
    except ValueError:
        raise FileError(BROKEN) from None


def _day(value):
    return timezone.localdate(_moment(f"{str(value).strip()[:10]} 00:00:00"))


def read_balance(content: bytes) -> BalanceRecord:
    table = list(islice(_rows(content), MAX_ROWS))
    if len(table) == MAX_ROWS:
        raise FileError("Balanço com linhas demais. Exporte um período menor.")
    details = next(i for i, row in enumerate(table) if _first(row) == DETAILS)
    header_at = next((i for i in range(details + 1, len(table)) if _first(table[i])), None)
    if header_at is None:
        raise FileError(BROKEN)
    header = [plain(cell) for cell in table[header_at]]
    missing = [name for name in COLUMNS.values() if plain(name) not in header]
    if missing:
        raise FileError(f"O balanço mudou. Falta a coluna: {', '.join(missing)}.")
    index = {key: header.index(plain(name)) for key, name in COLUMNS.items()}
    top = table[:details]
    start, end = _day(_meta(top, "de")), _day(_meta(top, "para"))
    payments, recharges, problems = [], [], []
    total_in = total_out = withdrawn = Decimal(0)
    for row in table[header_at + 1:]:
        data = {key: row[at] if at < len(row) else None for key, at in index.items()}
        if data["moment"] in (None, ""):
            continue
        day, amount = _day(data["moment"]), _money(data["amount"], COLUMNS["amount"])
        if not start <= day <= end:
            raise FileError(BROKEN)
        total_in, total_out = total_in + max(amount, 0), total_out + min(amount, 0)
        if not amount:
            continue
        kind, order_id = str(data["kind"] or "").strip()[:80], str(data["order_id"] or "").strip()
        words = plain(data["description"]).split()
        if not plain(data["status"]).startswith("transacao completa"):
            problems.append((day, f"{day:%d/%m/%Y}: “{kind}” de {amount} ainda não foi concluída e não entrou na conta."))
        elif re.fullmatch(r"[A-Za-z0-9]{6,30}", order_id):
            payments.append(PaymentRow(order_id=order_id, moment=_moment(data["moment"]), kind=kind, amount=amount))
        elif amount < 0 and "recarga" in words and "ads" in words:
            recharges.append(CreditRow(day=day, kind=RECHARGE, amount=-amount))
        elif amount < 0 and plain(kind).startswith("saque"):
            withdrawn -= amount
        else:
            problems.append((day, f"{day:%d/%m/%Y}: “{kind}” de {amount} não entrou na conta: o sistema não conhece "
                                  "este tipo de linha."))
    # o resumo do topo prova que nenhuma linha foi cortada ou alterada
    expected = [_money(_meta(top, name), name) for name in ("entrada total de dinheiro", "saida total de dinheiro")]
    if expected != [total_in, total_out]:
        raise FileError(f"O resumo do balanço não bate com as linhas. {BROKEN}")
    return BalanceRecord(
        start=start, end=end, payments=tuple(payments), recharges=tuple(recharges), withdrawn=withdrawn,
        problems=tuple(problems),
    )
