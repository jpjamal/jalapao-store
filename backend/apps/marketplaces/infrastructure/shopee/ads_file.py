"""Relatórios de Ads da Shopee (`.csv`): "Dados Gerais de Anúncios" e "Dados do GMV Max da Loja"."""

import csv
import io
import re
from dataclasses import replace
from datetime import datetime
from decimal import Decimal, InvalidOperation

from django.utils import timezone

from apps.common.domain.money import money
from apps.marketplaces.domain.records import DETAILED, GENERAL, AdsReportRecord, AdsRow, FileError
from apps.marketplaces.domain.text import plain

MAX_ROWS = 5_000
WRONG_FILE = (
    "Arquivo não reconhecido. Envie a planilha de pedidos (.xlsx) ou um relatório de Ads da Shopee (.csv): "
    "Dados Gerais de Anúncios, Dados do GMV Max da Loja ou Histórico de Transações de Anúncios."
)
COLUMNS = {
    "item_id": "ID do produto", "impressions": "Impressões", "clicks": "Cliques", "conversions": "Conversões",
    "items_sold": "Itens Vendidos", "gmv": "GMV", "spend": "Despesas",
}


def _number(value, name) -> Decimal:
    try:
        number = Decimal(str(value or "0").strip())
    except InvalidOperation:
        raise FileError(f"Valor que não é número na coluna {name} do relatório de Ads.") from None
    if not number.is_finite() or number < 0 or number > 1_000_000_000:
        raise FileError(f"Valor fora do esperado na coluna {name} do relatório de Ads.")
    return number


def _meta(lines, name) -> str:
    for line in lines:
        if line and plain(line[0]) == plain(name):
            return line[1].strip() if len(line) > 1 else ""
    raise FileError(WRONG_FILE)


def read_ads(content: bytes) -> AdsReportRecord:
    try:
        table = list(csv.reader(io.StringIO(content.decode("utf-8-sig"))))
    except (UnicodeDecodeError, csv.Error):
        raise FileError(WRONG_FILE) from None
    top = next((i for i, line in enumerate(table) if line and line[0].strip() == "#"), None)
    if top is None:
        raise FileError(WRONG_FILE)
    header = [plain(cell) for cell in table[top]]
    kind, title_column = (
        (GENERAL, "nome do anuncio") if "nome do anuncio" in header else (DETAILED, "nome do produto")
    )
    missing = [name for name in COLUMNS.values() if plain(name) not in header]
    if title_column not in header or missing:
        raise FileError(WRONG_FILE)
    period = re.fullmatch(r"(\d{2}/\d{2}/\d{4})\s*-\s*(\d{2}/\d{2}/\d{4})", _meta(table[:top], "Período"))
    try:
        start, end = (datetime.strptime(day, "%d/%m/%Y").date() for day in period.groups())
        generated = datetime.strptime(_meta(table[:top], "Data de Criação do Relatório"), "%d/%m/%Y %H:%M")
    except (AttributeError, ValueError):
        raise FileError("Período ou data de criação ilegíveis no relatório de Ads.") from None
    if start > end:
        raise FileError("Período invertido no relatório de Ads.")
    index = {key: header.index(plain(name)) for key, name in COLUMNS.items()}
    title = header.index(title_column)
    rows = []
    for line in table[top + 1:]:
        if not any(cell.strip() for cell in line):
            continue
        if len(line) < len(header) or len(rows) >= MAX_ROWS:
            raise FileError("Relatório de Ads incompleto ou grande demais. Baixe de novo na Shopee.")
        item_id = line[index["item_id"]].strip()
        if not re.fullmatch(r"\d{5,25}|-", item_id):
            raise FileError("Código de anúncio inválido no relatório de Ads.")
        rows.append(AdsRow(
            item_id="" if item_id == "-" else item_id,
            title=line[title].strip()[:300],
            gmv=money(_number(line[index["gmv"]], "GMV")),
            spend=money(_number(line[index["spend"]], "Despesas")),
            **{
                key: int(_number(line[index[key]], COLUMNS[key]))
                for key in ("impressions", "clicks", "conversions", "items_sold")
            },
        ))
    if not rows:
        raise FileError("O relatório de Ads não tem nenhuma linha.")
    if kind == DETAILED:
        _check_detailed(rows)
    rows = _mark_campaign(rows)
    return AdsReportRecord(
        kind=kind, shop_id=_meta(table[:top], "ID da Loja")[:30], start=start, end=end,
        generated_at=timezone.make_aware(generated), rows=tuple(rows),
    )


def _mark_campaign(rows) -> list:
    """Marca a linha da campanha da loja, a única que o relatório detalhado reparte. Com mais de uma linha sem código,
    ela precisa ser reconhecida pelo nome: tomar outra por ela contaria gasto em dobro ou a menos."""
    loose = [row for row in rows if not row.item_id]
    named = [row for row in loose if "gmv max" in plain(row.title)]
    if len(loose) > 1 and len(named) != 1:
        raise FileError("O relatório de Ads tem linhas sem código que o sistema não conhece. Nada foi importado.")
    chosen = named or loose
    return [replace(row, campaign=True) if row in chosen else row for row in rows]


def _check_detailed(rows):
    """A linha da loja tem de ser a soma dos anúncios, com um centavo de arredondamento por linha. Arquivo cortado
    ou filtrado por produto não passa."""
    shop = [row for row in rows if not row.item_id]
    products = sum((row.spend for row in rows if row.item_id), Decimal(0))
    if len(shop) != 1 or abs(shop[0].spend - products) > Decimal("0.01") * len(rows):
        raise FileError(
            "No relatório do GMV Max da Loja, a soma dos produtos não fecha com o total. Exporte sem filtro de produto."
        )
