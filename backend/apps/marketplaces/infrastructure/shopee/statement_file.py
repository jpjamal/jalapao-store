"""Extrato do crédito de Ads da Shopee (`.csv`): "Histórico de Transações de Anúncios"."""

import csv
import io
import re
from datetime import datetime
from decimal import Decimal, InvalidOperation

from apps.common.domain.money import money
from apps.marketplaces.domain.records import (
    AUTOMATIC, FREE, RECHARGE, CreditRow, FileError, StatementRecord,
)
from apps.marketplaces.domain.text import plain

TITLE = "historico de transacoes de anuncios"
MAX_ROWS = 5_000
DATE = "%d/%m/%Y"
BROKEN = "Extrato de Ads incompleto ou ilegível. Baixe de novo na Shopee."


def is_statement(content: bytes) -> bool:
    return TITLE in plain(content[:200].decode("utf-8-sig", errors="ignore"))


def _kind(name: str, amount: Decimal) -> str | None:
    """Tipo da linha; `None` é uma que o sistema não conhece."""
    text = plain(name)
    if amount < 0:
        return "spend" if "anuncios" in text or text.startswith("deduction for") else None
    if text == "credito de recarga":
        return RECHARGE
    if text.startswith("recarga automatica"):
        return AUTOMATIC
    return FREE if "free ads credit" in text else None


def _meta(table, name) -> str:
    found = next((line[1].strip() for line in table if len(line) > 1 and plain(line[0]).rstrip(":") == name), "")
    if not found:
        raise FileError(BROKEN)
    return found


def read_statement(content: bytes) -> StatementRecord:
    try:
        table = list(csv.reader(io.StringIO(content.decode("utf-8-sig"))))
    except (UnicodeDecodeError, csv.Error):
        raise FileError(BROKEN) from None
    top = next((i for i, line in enumerate(table) if line and plain(line[0]) == "sequencia"), None)
    if top is None or [plain(cell) for cell in table[top][1:4]] != ["tempo", "descricao", "quantidade"]:
        raise FileError(BROKEN)
    period = re.fullmatch(r"(\d{2}/\d{2}/\d{4})\s*--\s*(\d{2}/\d{2}/\d{4})", _meta(table[:top], "periodo"))
    if not period:
        raise FileError(BROKEN)
    rows, spend, problems = [], [], []
    lines = [line for line in table[top + 1:] if any(cell.strip() for cell in line)]
    if len(lines) > MAX_ROWS:
        raise FileError("Extrato de Ads grande demais. Exporte um período menor.")
    try:
        start, end = (datetime.strptime(day, DATE).date() for day in period.groups())
        for number, (position, when, name, value, *_) in enumerate(lines, start=1):
            day, amount = datetime.strptime(when.strip(), DATE).date(), Decimal(value.strip())
            # a numeração sem falha e o período provam que o arquivo está inteiro
            if int(position) != number or not start <= day <= end or not amount.is_finite():
                raise FileError(BROKEN)
            if not amount:
                continue
            kind = _kind(name, amount)
            if kind == "spend":
                spend.append((day, money(-amount)))
            elif kind:
                rows.append(CreditRow(day=day, kind=kind, amount=money(amount)))
            else:
                problems.append((day, f"{when.strip()}: “{name.strip()[:60]}” de {amount} não entrou na conta: o "
                                      "sistema não conhece este tipo de linha."))
    except (ValueError, InvalidOperation):
        raise FileError(BROKEN) from None
    return StatementRecord(
        shop_id=_meta(table[:top], "id da loja")[:30], start=start, end=end, credits=tuple(rows), spend=tuple(spend),
        problems=tuple(problems),
    )
