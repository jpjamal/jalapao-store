"""Formato neutro do que um marketplace informa (spec 063).

Quem lê a planilha (hoje) ou a API (no futuro) devolve estes objetos; os serviços só conhecem eles. Não há campo para
dado do comprador, de propósito."""

from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal

from apps.common.domain.money import money

ZERO = Decimal("0.00")


class FileError(ValueError):
    """Arquivo que não dá para usar. A mensagem vai para o dono, em português."""


@dataclass(frozen=True)
class OrderLineRecord:
    title: str
    variation: str
    sku: str
    unit_price: Decimal
    quantity: int
    returned_quantity: int
    subtotal: Decimal


@dataclass(frozen=True)
class OrderRecord:
    order_id: str
    status: str
    status_label: str
    created_at: datetime
    lines: tuple[OrderLineRecord, ...]
    cancel_reason: str = ""
    return_label: str = ""
    paid_at: datetime | None = None
    completed_at: datetime | None = None
    # pago pela loja
    seller_discount: Decimal = ZERO
    commission: Decimal = ZERO
    service_fee: Decimal = ZERO
    transaction_fee: Decimal = ZERO
    # Devolução Fácil Shopee: R$ 0,49 por pedido desde out/2026; a planilha traz e o balanço desconta
    easy_return_fee: Decimal = ZERO
    return_shipping: Decimal = ZERO
    # informativos: pagos pelo marketplace ou pelo comprador, não mudam o líquido
    commission_net: Decimal = ZERO
    service_fee_net: Decimal = ZERO
    marketplace_discount: Decimal = ZERO
    buyer_shipping: Decimal = ZERO
    buyer_total: Decimal = ZERO

    @property
    def gross(self) -> Decimal:
        return money(sum((line.subtotal for line in self.lines), ZERO))

    @property
    def fees(self) -> Decimal:
        return money(self.commission + self.service_fee + self.transaction_fee + self.easy_return_fee)

    @property
    def net(self) -> Decimal:
        """O que entra para a loja. Usa a comissão e a taxa de serviço **brutas**: as líquidas já descontam um
        incentivo do próprio marketplace e mostram mais do que a loja recebe."""
        return money(self.gross - self.seller_discount - self.fees - self.return_shipping)


@dataclass(frozen=True)
class AdsRow:
    """Linha de um relatório de Ads. Sem `item_id` não é de um anúncio; `campaign` é a campanha da loja inteira."""

    item_id: str
    title: str
    impressions: int
    clicks: int
    conversions: int
    items_sold: int
    gmv: Decimal
    spend: Decimal
    campaign: bool = False


@dataclass(frozen=True)
class AdsReportRecord:
    kind: str  # GENERAL ou DETAILED
    shop_id: str
    start: date
    end: date
    generated_at: datetime
    rows: tuple[AdsRow, ...]


@dataclass(frozen=True)
class CreditRow:
    """Crédito de Ads que entrou na conta da loja no marketplace."""

    day: date
    kind: str  # RECHARGE, AUTOMATIC ou FREE
    amount: Decimal


@dataclass(frozen=True)
class StatementRecord:
    """Extrato do crédito de Ads. `spend` e `problems` levam o dia, para cortar o que é de antes da data inicial."""

    shop_id: str
    start: date
    end: date
    credits: tuple[CreditRow, ...]
    spend: tuple[tuple[date, Decimal], ...]
    problems: tuple[tuple[date, str], ...]


@dataclass(frozen=True)
class PaymentRow:
    """Dinheiro de um pedido que entrou na conta do marketplace, ou saiu dela (valor negativo)."""

    order_id: str
    moment: datetime
    kind: str
    amount: Decimal


@dataclass(frozen=True)
class BalanceRecord:
    """Balanço da conta (spec 067). `withdrawn` é só informativo: saque não é despesa."""

    start: date
    end: date
    payments: tuple[PaymentRow, ...]
    recharges: tuple[CreditRow, ...]
    withdrawn: Decimal
    problems: tuple[tuple[date, str], ...]


RECHARGE = "recharge"  # paga pela loja: é a que sai do Caixa
AUTOMATIC = "automatic"  # tirada pela Shopee dos pedidos concluídos
FREE = "free"  # dada pela Shopee
GENERAL = "general"  # gasto da campanha da loja e de cada anúncio próprio
DETAILED = "detailed"  # como o gasto da campanha da loja se divide por anúncio
