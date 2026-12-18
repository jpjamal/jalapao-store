"""Número de série de uma unidade (specs 075 e 076): regra pura, sem banco."""

import re

MAX_LENGTH = 64


def normalize_serial(value: str) -> str:
    """Sem espaço nas pontas e em maiúsculas: o mesmo número lido ou digitado de jeitos diferentes vira um só."""
    return (value or "").strip().upper()


def serial_error(code: str) -> str | None:
    """Mensagem de erro para um número já normalizado, ou None se for válido."""
    if not code:
        return "Informe o número de série."
    if len(code) > MAX_LENGTH:
        return f"O número de série tem no máximo {MAX_LENGTH} caracteres."
    if any(ord(c) < 32 or ord(c) == 127 for c in code):
        return "O número de série tem um caractere que não dá para gravar."
    if re.search(r"\s", code):
        return "O número de série não pode ter espaço no meio."
    return None


def next_serials(prefix: str, last: int, count: int) -> list[str]:
    """Números gerados na produção (spec 076): `<prefixo>-NNNN`, continuando a sequência do produto."""
    return [f"{prefix}-{n:04d}" for n in range(last + 1, last + count + 1)]


def sequence_of(prefix: str, serial: str) -> int | None:
    """Sequência de um número gerado para este prefixo, ou None se não for dele."""
    found = re.fullmatch(re.escape(prefix) + r"-(\d+)", serial)
    return int(found.group(1)) if found else None
