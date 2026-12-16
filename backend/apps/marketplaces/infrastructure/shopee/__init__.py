"""Leitura dos arquivos que a central da Shopee exporta (spec 063). Reconhece pelo conteúdo, não pelo nome."""

from apps.marketplaces.domain.records import FileError

MAX_BYTES = 5 * 1024 * 1024


def read_file(content: bytes):
    """Devolve `("orders", ParsedOrders)`, `("balance", BalanceRecord)`, `("ads", AdsReportRecord)` ou
    `("statement", StatementRecord)`."""
    from apps.marketplaces.infrastructure.shopee.ads_file import read_ads
    from apps.marketplaces.infrastructure.shopee.balance_file import is_balance, read_balance
    from apps.marketplaces.infrastructure.shopee.orders_file import read_orders
    from apps.marketplaces.infrastructure.shopee.statement_file import is_statement, read_statement

    if not content:
        raise FileError("O arquivo está vazio.")
    if len(content) > MAX_BYTES:
        raise FileError("Arquivo maior que 5 MB. Exporte um período menor.")
    if content.startswith(b"PK\x03\x04"):
        return ("balance", read_balance(content)) if is_balance(content) else ("orders", read_orders(content))
    if is_statement(content):
        return "statement", read_statement(content)
    return "ads", read_ads(content)
