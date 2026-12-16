"""Comparação de textos do marketplace: sem acento, sem maiúscula e sem espaço sobrando."""

import re
import unicodedata


def plain(value) -> str:
    text = unicodedata.normalize("NFKD", str(value or "")).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", text).strip().lower()


def title_key(title) -> str:
    """Chave do título de um anúncio. A Shopee às vezes acrescenta " [2]" no fim do mesmo anúncio."""
    return re.sub(r"\s*\[\d+\]$", "", plain(title))[:300]
