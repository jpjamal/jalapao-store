"""Contas de Ads (spec 063): períodos dos relatórios, divisão por dia e a campanha da loja por anúncio.

Dois relatórios se completam. O **geral** traz o gasto de cada anúncio próprio e uma linha da campanha da loja inteira
(GMV Max da Loja). O **detalhado** diz como essa linha se divide por anúncio. O gasto de um anúncio é a soma dos dois."""

from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date, timedelta
from decimal import Decimal

from apps.common.domain.money import money

ZERO = Decimal(0)
DAY = timedelta(days=1)
METRICS = ("impressions", "clicks", "conversions", "items_sold", "gmv")


@dataclass(frozen=True)
class Report:
    """Um relatório em vigor. `own` e `shop`: gasto por anúncio e da campanha da loja; `metrics`: por anúncio."""

    start: date
    end: date
    generated_on: date
    generated_at: object
    own: dict  # anúncio → gasto (no detalhado: parte do anúncio na campanha da loja)
    shop: Decimal
    metrics: dict = field(default_factory=dict)
    other: Decimal = ZERO  # linhas sem anúncio que não são a campanha da loja

    @property
    def total(self) -> Decimal:
        return sum(self.own.values(), ZERO) + self.shop + self.other

    @property
    def last_day(self) -> date:
        """Último dia com dado: relatório gerado antes do fim do período não sabe o que veio depois."""
        return max(self.start, min(self.end, self.generated_on))

    @property
    def days(self) -> int:
        return (self.last_day - self.start).days + 1

    @property
    def last_day_open(self) -> bool:
        """Gerado no próprio último dia (ou antes): falta gasto daquele dia."""
        return self.generated_on <= self.end


def overlap(a_start, a_end, b_start, b_end) -> int:
    """Dias em comum entre dois períodos."""
    return max(0, (min(a_end, b_end) - max(a_start, b_start)).days + 1)


REPLACES, SEPARATE, COVERED, PARTIAL = "replaces", "separate", "covered", "partial"


def relation(new_start, new_end, old_start, old_end) -> str:
    """O período novo diante de um que já existe."""
    if not overlap(new_start, new_end, old_start, old_end):
        return SEPARATE
    if new_start <= old_start and new_end >= old_end:
        return REPLACES
    return COVERED if old_start <= new_start and old_end >= new_end else PARTIAL


@dataclass
class Spend:
    """Gasto de um período. `by_listing` + `unallocated` = `total`, no centavo."""

    total: Decimal
    by_listing: dict
    unallocated: Decimal
    metrics: dict
    estimated: bool  # algum relatório foi cortado pelo período e dividido por dia
    has_data: bool


def _share(report, start, end) -> Decimal:
    common = overlap(start, end, report.start, report.last_day)
    return Decimal(1) if common == report.days else Decimal(common) / report.days


def _campaign(general, detailed):
    """Campanha da loja dentro de um relatório geral: (gasto por anúncio, total, algum detalhado foi cortado).

    Detalhados de dentro do período que o cobrem inteiro e foram gerados depois são os mais atuais: vale o total
    deles. Senão vale o total do geral, e o que o detalhado não explicou fica sem anúncio. Detalhado que passa dos
    limites do geral (cortado) só reparte o que falta explicar: dividido por dia, ele não sabe o total."""
    by_listing, inside, days_inside, newest = defaultdict(Decimal), ZERO, 0, None
    crossing, days_crossing = [], 0
    for report in detailed:
        common = overlap(general.start, general.last_day, report.start, report.last_day)
        if not common:
            continue
        if common != report.days:
            crossing.append((report, _share(report, general.start, general.last_day)))
            days_crossing += common
            continue
        for listing, value in report.own.items():
            by_listing[listing] += value
        inside += report.shop
        days_inside += common
        newest = max(newest, report.generated_at) if newest else report.generated_at
    if newest and days_inside >= general.days and newest >= general.generated_at:
        return by_listing, inside, False
    total = max(general.shop, inside)
    estimate = sum((report.shop * share for report, share in crossing), ZERO)
    if estimate:
        left = total - inside
        # com todos os dias explicados, reparte tudo o que falta; senão, no máximo o que falta
        goal = left if days_inside + days_crossing >= general.days else min(left, estimate)
        for report, share in crossing:
            for listing, value in report.own.items():
                by_listing[listing] += value * share * goal / estimate
    return by_listing, total, bool(crossing)


def spend_between(general, detailed, start, end) -> Spend:
    """Gasto com Ads de `start` a `end`, somando os relatórios em vigor. Relatório cortado pelo período entra na
    proporção dos dias. Detalhado sem o geral correspondente também conta, pela campanha da loja."""
    by_listing, total, estimated, found = defaultdict(Decimal), ZERO, False, False
    metrics = defaultdict(lambda: dict.fromkeys(METRICS, ZERO))

    def add(report, values, amount, cut=False):
        nonlocal total, estimated, found
        share = _share(report, start, end)
        if not share:
            return
        found = True
        estimated = estimated or cut or share != 1
        total += amount * share
        for listing, value in values.items():
            by_listing[listing] += value * share

    for report in general:
        campaign, shop, cut = _campaign(report, detailed)
        values = defaultdict(Decimal, campaign)
        for listing, value in report.own.items():
            values[listing] += value
        add(report, values, report.total - report.shop + shop, cut)
    for report in detailed:
        if not any(overlap(report.start, report.last_day, g.start, g.last_day) for g in general):
            add(report, report.own, report.total - sum(report.own.values(), ZERO))
    for report in [*general, *detailed]:
        share = _share(report, start, end)
        for listing, values in report.metrics.items() if share else ():
            for name in METRICS:
                metrics[listing][name] += values[name] * share
    rounded = {listing: money(value) for listing, value in by_listing.items()}
    total = money(total)
    return Spend(
        total=total, by_listing=rounded, unallocated=money(total - sum(rounded.values(), ZERO)),
        metrics={listing: dict(values) for listing, values in metrics.items()}, estimated=estimated, has_data=found,
    )


def gaps(reports, start, end) -> list[tuple[date, date]]:
    """Períodos de `start` a `end` sem relatório nenhum."""
    missing, day = [], start
    for report in sorted(reports, key=lambda r: r.start):
        if report.last_day < day:
            continue
        if report.start > end:
            break
        if report.start > day:
            missing.append((day, report.start - DAY))
        day = report.last_day + DAY
    if day <= end:
        missing.append((day, end))
    return missing


def groups(links: dict) -> dict:
    """Junta anúncios que vendem o mesmo produto e produtos do mesmo anúncio (várias cores): o gasto de Ads é do
    anúncio, então eles só podem ser comparados juntos. `links`: anúncio → produtos. Devolve, para cada anúncio e
    produto, a chave do grupo."""
    parent = {}

    def root(node):
        while parent[node] != node:
            parent[node] = parent[parent[node]]
            node = parent[node]
        return node

    for listing, products in links.items():
        parent.setdefault(("listing", listing), ("listing", listing))
        for product in products:
            parent.setdefault(("product", product), ("product", product))
            parent[root(("product", product))] = root(("listing", listing))
    return {node: root(node) for node in parent}
