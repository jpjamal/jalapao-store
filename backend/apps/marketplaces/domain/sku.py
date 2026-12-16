"""O SKU da loja escrito no anúncio da Shopee (spec 064)."""

import re

from apps.marketplaces.domain.text import plain

MAX_UNITS = 1000
WITH_UNITS = re.compile(r"(.+?)\s*[X*×]\s*(\d{1,4})")
KIT_WORDS = {"kit", "kits", "combo", "combos"}
# "2", "3 peças", "2un"; "30W" e "42mm" são medida, não quantidade
QUANTITY = re.compile(r"(?<!\w)(?<!\d[.,])(\d+)\s*(?:x|un|und|unid\w*|pc|pcs|pecas?)?(?!\w|[.,]\d)")


def normal(code) -> str:
    return str(code or "").strip().upper()


def read(code, skus):
    """(SKU da loja, unidades por item) do código escrito no anúncio, ou None se não for da loja. Unidades None: o
    código não diz."""
    code = normal(code)
    if code in skus:
        return code, None
    match = WITH_UNITS.fullmatch(code)
    if match and match[1] in skus and 1 <= int(match[2]) <= MAX_UNITS:
        return match[1], int(match[2])
    return None


def looks_like_kit(title, variation, product="") -> bool:
    """O item vendido pode ter mais de uma unidade do produto? Na dúvida, o dono responde."""
    words = set(re.findall(r"\w+", plain(f"{title} {variation}")))
    if words & KIT_WORDS and not set(re.findall(r"\w+", plain(product))) & KIT_WORDS:
        return True
    return any(int(number) > 1 for number in QUANTITY.findall(plain(variation)))


def code_for(sku, units) -> str:
    """O que escrever no campo SKU do anúncio."""
    return sku if units == 1 else f"{sku}x{units}"
