"""Meses dos gráficos (specs 045 e 053): os últimos N meses até o de hoje, do mais antigo para o mais novo, cada um
pelo primeiro dia. O mês de hoje entra e é parcial."""

from datetime import date


def last_months(hoje: date, count: int) -> list[date]:
    months = []
    year, month = hoje.year, hoje.month
    for _ in range(count):
        months.append(date(year, month, 1))
        year, month = (year, month - 1) if month > 1 else (year - 1, 12)
    months.reverse()
    return months


def month_key(day: date) -> str:
    return f"{day.year}-{day.month:02d}"
