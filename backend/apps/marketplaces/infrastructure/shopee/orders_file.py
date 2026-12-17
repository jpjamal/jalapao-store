"""Planilha de pedidos da Shopee (`Order.all….xlsx`).

Lê só as colunas da lista abaixo, pelo nome do cabeçalho. As colunas do comprador (nome, usuário, telefone, CPF,
endereço, observação) nunca saem do arquivo (063-C2)."""

import io
import re
import zipfile
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal, InvalidOperation

from django.utils import timezone

from apps.common.domain.money import money
from apps.marketplaces.domain import orders as status
from apps.marketplaces.domain.records import FileError, OrderLineRecord, OrderRecord
from apps.marketplaces.domain.text import plain

MAX_ROWS = 20_000
MAX_UNZIPPED = 60 * 1024 * 1024

COLUMNS = {
    "order_id": "ID do pedido",
    "status": "Status do pedido",
    "cancel_reason": "Cancelar Motivo",
    "return_label": "Status da Devolução / Reembolso",
    "created_at": "Data de criação do pedido",
    "paid_at": "Hora do pagamento do pedido",
    "completed_at": "Hora completa do pedido",
    "title": "Nome do Produto",
    "sku": "Número de referência SKU",
    "variation": "Nome da variação",
    "unit_price": "Preço acordado",
    "quantity": "Quantidade",
    "returned_quantity": "Returned quantity",
    "subtotal": "Subtotal do produto",
    "seller_coupon": "Cupom do vendedor",
    "seller_cashback": "Coin Cashback Voucher Amount Sponsored by Seller",
    "seller_pix": "Incentivo Pix da loja",
    "seller_bundle": "Desconto da Leve Mais por Menos do vendedor",
    "shopee_coupon": "Cupom",
    "shopee_pix": "Incentivo Pix Shopee",
    "buyer_total": "Valor Total",
    "buyer_shipping": "Taxa de envio pagas pelo comprador",
    "return_shipping": "Taxa de Envio Reversa",
    "transaction_fee": "Taxa de transação",
    "commission": "Taxa de comissão bruta",
    "commission_net": "Taxa de comissão líquida",
    "service_fee": "Taxa de serviço bruta",
    "service_fee_net": "Taxa de serviço líquida",
    "easy_return_fee": "Devolução Fácil Shopee",
}
# a Shopee tira estas colunas quando a exportação não tem pedido que as use (sem cancelado, sem motivo)
OPTIONAL = {"cancel_reason", "easy_return_fee"}
# valores do pedido inteiro, que a planilha repete em cada item
ORDER_MONEY = (
    "seller_coupon", "seller_cashback", "seller_pix", "seller_bundle", "shopee_coupon", "shopee_pix", "buyer_total",
    "buyer_shipping", "return_shipping", "transaction_fee", "commission", "commission_net", "service_fee",
    "service_fee_net", "easy_return_fee",
)
WRONG_FILE = "Esta planilha não é a de pedidos da Shopee (Order.all). Exporte em Meus Pedidos → Exportar."


@dataclass(frozen=True)
class ParsedOrders:
    orders: tuple[OrderRecord, ...]
    problems: tuple[str, ...]


def _money(value, name) -> Decimal:
    if value in (None, ""):
        return Decimal("0.00")
    try:
        amount = Decimal(str(value).strip())
    except InvalidOperation:
        raise FileError(f"Valor que não é número na coluna {name}.") from None
    if not amount.is_finite() or abs(amount) > 1_000_000:
        raise FileError(f"Valor fora do esperado na coluna {name}.")
    return money(amount)


def _integer(value, name) -> int:
    amount = _money(value, name)
    if amount != amount.to_integral_value() or amount < 0:
        raise FileError(f"Quantidade inválida na coluna {name}.")
    return int(amount)


def _moment(value):
    text = str(value or "").strip()
    if not text or text == "-":
        return None
    for form in ("%Y-%m-%d %H:%M", "%Y-%m-%d %H:%M:%S"):
        try:
            return timezone.make_aware(datetime.strptime(text, form))
        except ValueError:
            continue
    raise FileError("Data em formato desconhecido na planilha de pedidos.")


def _status(label, return_label, lines) -> str:
    """Situação do pedido no vocabulário da loja. Devolução aprovada vence: a Shopee deixa o pedido "Concluído"."""
    text, returned = plain(label), plain(return_label)
    if text.startswith("cancel"):
        return status.CANCELLED
    approved = any(word.startswith("aprovad") for word in returned.split()) and "nao" not in returned.split()
    if approved or any(line.returned_quantity for line in lines):
        return status.RETURNED
    for start, found in (
        ("nao pago", status.UNPAID), ("a enviar", status.TO_SHIP), ("enviado", status.SHIPPED),
        ("entregue", status.DELIVERED), ("o comprador pode pedir", status.DELIVERED), ("conclu", status.COMPLETED),
    ):
        if text.startswith(start):
            return found
    return status.UNKNOWN


def _rows(content):
    import openpyxl

    try:
        with zipfile.ZipFile(io.BytesIO(content)) as package:
            if sum(info.file_size for info in package.infolist()) > MAX_UNZIPPED:
                raise FileError("Planilha grande demais. Exporte um período menor.")
        book = openpyxl.load_workbook(io.BytesIO(content), read_only=True, data_only=True, keep_links=False)
        sheet = book.worksheets[0]
        # a dimensão gravada por alguns exportadores vem errada e cortaria a leitura
        sheet.reset_dimensions()
        yield from sheet.iter_rows(values_only=True)
    except FileError:
        raise
    except Exception as exc:  # arquivo corrompido falha de muitas formas dentro do openpyxl
        raise FileError("Não foi possível abrir a planilha. Baixe de novo na Shopee e envie sem editar.") from exc


def read_orders(content: bytes) -> ParsedOrders:
    rows = _rows(content)
    header = [plain(cell) for cell in next(rows, ())]
    # cabeçalho repetido na planilha: vale a primeira coluna com o nome
    index = {key: header.index(plain(name)) for key, name in COLUMNS.items() if plain(name) in header}
    if "order_id" not in index or "subtotal" not in index:
        raise FileError(WRONG_FILE)
    missing = [COLUMNS[key] for key in COLUMNS if key not in index and key not in OPTIONAL]
    if missing:
        raise FileError(f"A planilha de pedidos mudou. Falta a coluna: {', '.join(missing)}.")
    found: dict[str, list[dict]] = {}
    for number, row in enumerate(rows, start=2):
        if number > MAX_ROWS:
            raise FileError("Planilha com linhas demais. Exporte um período menor.")
        data = {key: row[position] if position < len(row) else None for key, position in index.items()}
        order_id = str(data["order_id"] or "").strip()
        if not order_id:
            continue
        if not re.fullmatch(r"[A-Za-z0-9]{6,30}", order_id):
            raise FileError(f"Número de pedido inválido na linha {number}.")
        found.setdefault(order_id, []).append(data)
    if not found:
        raise FileError("A planilha não tem nenhum pedido.")
    orders, problems = [], []
    for order_id, lines in found.items():
        record = _order(order_id, lines)
        (orders if isinstance(record, OrderRecord) else problems).append(record)
    return ParsedOrders(tuple(orders), tuple(problems))


def _order(order_id, rows):
    """O pedido, ou o texto do problema quando os valores dele não se explicam."""
    first = rows[0]
    amounts = {}
    for key in ORDER_MONEY:
        values = {_money(row.get(key), COLUMNS[key]) for row in rows}
        if len(values) > 1:
            return f"Pedido {order_id}: “{COLUMNS[key]}” tem valores diferentes entre os itens."
        amounts[key] = values.pop()
    lines = tuple(
        OrderLineRecord(
            title=str(row["title"] or "").strip()[:300],
            variation=str(row["variation"] or "").strip()[:150],
            sku=str(row["sku"] or "").strip()[:100],
            unit_price=_money(row["unit_price"], COLUMNS["unit_price"]),
            quantity=_integer(row["quantity"], COLUMNS["quantity"]),
            returned_quantity=_integer(row["returned_quantity"], COLUMNS["returned_quantity"]),
            subtotal=_money(row["subtotal"], COLUMNS["subtotal"]),
        )
        for row in rows
    )
    if any(not line.title or not line.quantity for line in lines):
        return f"Pedido {order_id}: item sem nome ou sem quantidade."
    if any(line.subtotal != money(line.unit_price * line.quantity) for line in lines):
        return f"Pedido {order_id}: o subtotal não é preço × quantidade."
    created_at = _moment(first["created_at"])
    if created_at is None:
        return f"Pedido {order_id}: sem data de criação."
    return OrderRecord(
        order_id=order_id,
        status=_status(first["status"], first["return_label"], lines),
        status_label=str(first["status"] or "").strip()[:120],
        cancel_reason=str(first.get("cancel_reason") or "").strip()[:200],
        return_label=str(first["return_label"] or "").strip()[:120],
        created_at=created_at,
        paid_at=_moment(first["paid_at"]),
        completed_at=_moment(first["completed_at"]),
        lines=lines,
        seller_discount=money(
            amounts["seller_coupon"] + amounts["seller_cashback"] + amounts["seller_pix"] + amounts["seller_bundle"]
        ),
        marketplace_discount=money(amounts["shopee_coupon"] + amounts["shopee_pix"]),
        **{
            key: amounts[key]
            for key in ("commission", "commission_net", "service_fee", "service_fee_net", "transaction_fee",
                        "easy_return_fee", "return_shipping", "buyer_shipping", "buyer_total")
        },
    )
