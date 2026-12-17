"""Conferência dos pedidos importados com as vendas da loja (spec 063): a situação de cada pedido, o que dá para fazer
com ele e a aplicação do que o dono escolheu.

A tela manda só o pedido e a ação. Valores, produtos e a própria situação saem do banco, e são conferidos de novo na
hora de aplicar, com o pedido travado."""

import logging
import uuid
from collections import defaultdict
from dataclasses import dataclass, field
from decimal import ROUND_CEILING, Decimal

from django.core.exceptions import ObjectDoesNotExist, ValidationError
from django.db import IntegrityError, transaction
from django.db.models import F, Q
from django.utils import timezone

from apps.common.domain.money import CENTAVO, money
from apps.catalog.kits import parts_map, stock_needs
from apps.catalog.models import Product
from apps.inventory.models import Stock
from apps.marketplaces.domain import orders as rules
from apps.marketplaces.models import MarketplaceOrder
from apps.marketplaces.services.channel import settings_for
from apps.marketplaces.services.links import line_key, product_map
from apps.marketplaces.services.matching import (
    closeness,
    current_sale,
    is_live,
    locked_sale,
    sales_by_number,
    similar_sales,
    units_of,
    unnumbered_sales,
)
from apps.marketplaces.services.recharges import evidence
from apps.sales.models import Sale
from apps.sales.services import apply_order_values, cancel_sale, create_sale
from apps.supplies.models import ProductSupply

logger = logging.getLogger(__name__)

# situações
NEW, MATCHED, DIFFERENT, SIMILAR, CANCELLED, RETURNED = "new", "matched", "different", "similar", "cancelled", "returned"
UNMAPPED, NO_STOCK, MISMATCH, CLOSED, UNKNOWN = "unmapped", "no_stock", "mismatch", "closed", "unknown"
SITUATIONS = [NEW, MATCHED, DIFFERENT, SIMILAR, CANCELLED, RETURNED, UNMAPPED, NO_STOCK, MISMATCH, CLOSED, UNKNOWN]
# ações
CREATE, COMPLETE, ADS, SHEET, KEEP, LINK, CANCEL, DISMISS = (
    "create", "complete", "ads", "sheet", "keep", "link", "cancel", "dismiss"
)
ACTIONS = [CREATE, COMPLETE, ADS, SHEET, KEEP, LINK, CANCEL, DISMISS]
MAX_ORDERS = 100
CHANGED = "Este pedido mudou desde a conferência. Atualize a tela e confira de novo."


@dataclass
class Case:
    """Um pedido que pede atenção."""

    order: MarketplaceOrder
    situation: str
    actions: tuple = ()
    suggested: str | None = None  # já marcada na tela
    hint: str | None = None  # só destacada: o dono escolhe
    sale: object = None
    difference: Decimal = Decimal(0)  # quanto o pedido paga a mais que a venda registrada
    message: str = ""
    products: list = field(default_factory=list)  # [(produto, unidades, valor)]


def _products(order, links):
    """Produtos do pedido, somados, e os itens que ainda não têm produto."""
    found, missing = {}, []
    for line in order.lines.all():
        link = links.get(line_key(line))
        if link is None:
            missing.append(line)
            continue
        product, units, value = found.get(link.product_id, (link.product, 0, Decimal(0)))
        found[link.product_id] = (product, units + line.quantity * link.units, value + line.subtotal)
    return list(found.values()), missing


def _diagnose(order, sale, links, withheld=lambda order: None) -> Case | None:
    """Situação do pedido diante da venda achada. `None`: não há o que fazer. `withheld` diz se o extrato de Ads mostra a
    recarga automática do pedido; sem extrato, vale a suposição dos 3%."""
    over = order.status in (rules.CANCELLED, rules.RETURNED)
    if sale is not None and not is_live(sale):
        if over:
            return None
        return Case(order, CLOSED, (DISMISS,), sale=sale, message=(
            "Este pedido foi cancelado ou excluído na sua loja. Se ele valeu, registre de novo em Pedidos com este número."
        ))
    if over:
        if sale is None:
            return None
        if order.status == rules.CANCELLED:
            return Case(order, CANCELLED, (CANCEL,), CANCEL, sale=sale, message=order.cancel_reason)
        return Case(order, RETURNED, (CANCEL, DISMISS), sale=sale, message=(
            "Devolução aprovada na Shopee. Cancele na sua loja se a peça voltou para o estoque."
        ))
    if order.status == rules.UNPAID:
        return None
    products, missing = _products(order, links)
    if order.status == rules.UNKNOWN:
        return Case(order, UNKNOWN, sale=sale, products=products, message=(
            f"O sistema não conhece a situação “{order.status_label}”. Nada foi feito com este pedido."
        ))
    if missing:
        names = "; ".join(f"{line.title} ({line.variation})" if line.variation else line.title for line in missing)
        return Case(order, UNMAPPED, sale=sale, products=products, message=f"Diga qual é o produto de: {names}.")
    if sale is None:
        return Case(order, NEW, (CREATE,), CREATE, products=products)
    if sale.channel != order.channel:
        return Case(order, MISMATCH, sale=sale, products=products, message=(
            "O pedido com este número está em outro canal na sua loja. Corrija o canal em Pedidos."
        ))
    if units_of(sale) != {product.pk: units for product, units, _ in products}:
        return Case(order, MISMATCH, sale=sale, products=products, message=(
            "Na sua loja, os produtos ou as quantidades são outros. Corrija em Pedidos, ou troque o produto do anúncio aqui."
        ))
    difference = order.net - sale.net - sale.ads_withheld
    if abs(difference) <= CENTAVO:
        return Case(order, MATCHED, (COMPLETE,), COMPLETE, sale=sale, products=products)
    recharge = rules.looks_like_ads_recharge(difference, order.gross) and withheld(order) is not False
    return Case(
        order, DIFFERENT, (ADS, SHEET, KEEP) if difference > 0 else (SHEET, KEEP), hint=ADS if recharge else None,
        sale=sale, difference=difference, products=products,
    )


def _pending(channel) -> list:
    """Pedidos ainda não conferidos, ou que mudaram de valor depois da conferência, do mais antigo para o mais novo.
    O já conferido volta quando a venda dele foi cancelada aqui e registrada de novo com o mesmo número."""
    orders = MarketplaceOrder.objects.filter(channel=channel).select_related("sale").prefetch_related(
        "lines", "sale__items__product"
    )
    checked = Q(sale__isnull=False, checked_net__isnull=False, checked_net=F("net"))
    gone = list(orders.filter(checked).filter(Q(sale__status="cancelled") | Q(sale__deleted_at__isnull=False)))
    numbered = sales_by_number([order.order_id for order in gone])
    remade = [order for order in gone if current_sale(order, numbered) != order.sale]
    return sorted([*orders.exclude(checked), *remade], key=lambda order: (order.ordered_at, order.order_id))


def _units(case) -> dict:
    return {product.pk: units for product, units, _ in case.products}


def _similar(case, sale, better="") -> Case:
    message = "Na sua loja há um pedido sem número com o mesmo produto em data próxima."
    if better:
        message += f" Ele combina melhor com o {better}: confirme que este ainda não foi registrado."
    return Case(
        case.order, SIMILAR, (LINK, CREATE), sale=sale, products=case.products, message=message,
        difference=case.order.net - sale.net - sale.ads_withheld,
    )


def _ask_about_similar(cases, channel) -> list:
    """Antes de criar: há uma venda sem número que pode ser este pedido? Cada venda vai para o pedido mais parecido,
    e o pedido que ficou sem a dele também pergunta. Nenhum dos dois vem marcado: a escolha é do dono."""
    new = [case for case in cases if case.situation == NEW]
    sales = unnumbered_sales(channel) if new else []
    options = {case.order.pk: similar_sales(case.order, _units(case), sales) for case in new}
    pairs = sorted(
        ((case.order, sale) for case in new for sale in options[case.order.pk]),
        key=lambda pair: (closeness(*pair), pair[0].ordered_at, pair[0].order_id),
    )
    given, owner = {}, {}
    for order, sale in pairs:
        if order.pk not in given and sale.pk not in owner:
            given[order.pk], owner[sale.pk] = sale, order.order_id
    found = []
    for case in cases:
        close = options.get(case.order.pk)
        if close:
            sale = given.get(case.order.pk, close[0])
            better = owner[sale.pk] if owner[sale.pk] != case.order.order_id else ""
            case = _similar(case, sale, better)
        found.append(case)
    return found


def _check_stock(case, available, kits, parts):
    """Desconta os pedidos novos na ordem em que chegaram: quem não couber no saldo já aparece avisado. Kit (spec 069)
    conta as peças."""
    inactive = [product.name for product, _, _ in case.products if not product.active]
    for product, _, _ in case.products:
        if product.is_kit and not kits.get(product.pk):
            inactive.append(f"{product.name} (kit sem peças)")
        inactive += [parts[part_id].name for part_id, _ in kits.get(product.pk, []) if not parts[part_id].active]
    needs = stock_needs(((product, units) for product, units, _ in case.products), kits)
    names = {product.pk: product.name for product, _, _ in case.products} | {pk: p.name for pk, p in parts.items()}
    short = [
        f"{names[product_id]}: precisa de {units}, há {max(available[product_id], 0)}"
        for product_id, units in needs.items() if available[product_id] < units
    ]
    if inactive:
        case.situation, case.actions, case.suggested = NO_STOCK, (), None
        case.message = f"Produto inativo no catálogo: {', '.join(inactive)}."
    elif short:
        case.situation, case.suggested = NO_STOCK, None
        case.message = f"Sem estoque suficiente. {'; '.join(short)}. Dê entrada no estoque e aplique de novo."
    else:
        for product_id, units in needs.items():
            available[product_id] -= units


def reconciliation(channel) -> dict:
    """Pedidos que pedem atenção, do mais antigo para o mais novo, e quantos não pedem nada."""
    orders = _pending(channel)
    links, withheld = product_map(channel), evidence(channel)
    numbered = sales_by_number([
        order.order_id for order in orders if order.sale is None or not is_live(order.sale)
    ])
    cases, quiet = [], defaultdict(int)
    for order in orders:
        case = _diagnose(order, current_sale(order, numbered), links, withheld)
        if case:
            cases.append(case)
        else:
            quiet[order.status] += 1
    cases = _ask_about_similar(cases, channel)
    available = defaultdict(int, Stock.objects.values_list("product_id", "quantity"))
    for case in cases:
        if case.situation == CANCELLED:
            for item in case.sale.items.prefetch_related("parts"):
                for product_id, units in [(p.product_id, p.quantity) for p in item.parts.all()] or [
                    (item.product_id, item.quantity)
                ]:
                    available[product_id] += units
    kits = parts_map({p.pk for case in cases if case.situation == NEW for p, _, _ in case.products if p.is_kit})
    parts = Product.objects.in_bulk({part_id for lines in kits.values() for part_id, _ in lines})
    for case in cases:
        if case.situation == NEW:
            _check_stock(case, available, kits, parts)
    done = MarketplaceOrder.objects.filter(channel=channel, sale__isnull=False, checked_net=F("net"))
    return {
        "orders": [_row(case) for case in cases],
        "checked": done.count(),
        "unpaid": quiet[rules.UNPAID],
        "cancelled": quiet[rules.CANCELLED],
        "returned": quiet[rules.RETURNED],
    }


def _row(case) -> dict:
    order, sale = case.order, case.sale
    unusual = order.seller_discount or order.transaction_fee or order.return_shipping
    return {
        "id": order.pk, "order_id": order.order_id, "ordered_on": timezone.localdate(order.ordered_at),
        "status": order.status, "status_label": order.get_status_display(), "situation": case.situation,
        "actions": list(case.actions), "suggested": case.suggested, "hint": case.hint, "message": case.message,
        "lines": [
            {"title": line.title, "variation": line.variation, "quantity": line.quantity}
            for line in order.lines.all()
        ],
        "products": [{"name": product.name, "units": units} for product, units, _ in case.products],
        "gross": order.gross, "fees": order.fees, "seller_discount": order.seller_discount,
        "return_shipping": order.return_shipping, "net": order.net, "difference": case.difference,
        "unusual": bool(unusual),
        "sale": {
            "id": sale.pk, "reference": sale.reference, "sold_on": sale.sold_on, "net": sale.net,
            "ads_withheld": sale.ads_withheld, "received": sale.received_at is not None,
        } if sale else None,
    }


def apply(*, channel, choices, actor) -> dict:
    """Aplica as escolhas. `choices`: [{"id", "action", "sale_id"}], com a venda que a tela mostrou. Cada pedido é uma
    transação: o que falha não derruba os outros e volta na lista com o motivo. Cancelamentos vão primeiro, para o
    estoque voltar antes das vendas novas; depois, do pedido mais antigo para o mais novo."""
    config = settings_for(channel)
    dates = dict(MarketplaceOrder.objects.filter(
        channel=channel, pk__in=[choice["id"] for choice in choices]
    ).values_list("pk", "ordered_at"))
    if len(dates) != len(choices):
        raise ValidationError({"orders": "Pedido repetido ou inexistente. Atualize a tela."})
    result = {"applied": 0, "failed": []}
    for choice in sorted(choices, key=lambda c: (c["action"] != CANCEL, dates[c["id"]])):
        try:
            with transaction.atomic():
                _apply_one(config, choice, actor)
            result["applied"] += 1
        except (ValidationError, ObjectDoesNotExist, IntegrityError) as exc:
            known = isinstance(exc, ValidationError)
            if not known:
                logger.error("marketplace.conferido erro=%s pedido=%s", type(exc).__name__, choice["id"])
            order_id = MarketplaceOrder.objects.values_list("order_id", flat=True).get(pk=choice["id"])
            result["failed"].append({
                "order_id": order_id,
                "message": " ".join(exc.messages) if known else "Não foi possível aplicar. Nada mudou neste pedido.",
            })
    logger.info("marketplace.conferido aplicados=%s falhas=%s", result["applied"], len(result["failed"]))
    return result


def _apply_one(config, choice, actor):
    order = MarketplaceOrder.objects.select_for_update().get(pk=choice["id"])
    action, net = choice["action"], order.net
    sale = current_sale(order, sales_by_number([order.order_id]))
    if order.sale_id and order.checked_net == net and sale == order.sale:
        if action == order.checked_action:
            return  # repetição do mesmo pedido: já foi aplicado
        raise ValidationError("Este pedido já foi conferido com outra escolha. Atualize a tela.")
    if sale is not None:
        if MarketplaceOrder.objects.filter(sale=sale).exclude(pk=order.pk).exists():
            raise ValidationError("O pedido da sua loja com este número já está ligado a outro.")
        sale = locked_sale(sale.pk)
    case = _diagnose(order, sale, product_map(order.channel))
    if case is not None and case.situation == NEW:
        case = _answered(case, action, choice.get("sale_id"))
    if case is None or action not in case.actions:
        raise ValidationError(CHANGED)
    if order.sale_id and case.sale is not None and case.sale.pk != order.sale_id:
        # venda refeita: o código do pedido sai da cancelada, que continua com a referência, e vai para a nova
        Sale.objects.filter(pk=order.sale_id).update(external_channel="", external_id="", updated_at=timezone.now())
    if action == CREATE:
        order.sale = _create(config, case, actor)
    else:
        order.sale = case.sale
    order.checked_net, order.checked_action = net, action
    if action == CANCEL:
        cancel_sale(sale_id=case.sale.pk, actor=actor)
    elif action == LINK and abs(case.difference) > CENTAVO:
        order.checked_net = None  # ligada, mas o dono ainda escolhe o que fazer com a diferença
    elif action in (COMPLETE, KEEP, LINK):
        _fill(case, net=case.sale.net, ads_withheld=case.sale.ads_withheld, actor=actor)
    elif action == ADS:
        _fill(case, net=case.sale.net, ads_withheld=case.sale.ads_withheld + case.difference, actor=actor)
    elif action == SHEET:
        _fill(case, net=net - case.sale.ads_withheld, ads_withheld=case.sale.ads_withheld, actor=actor)
    order.save(update_fields=["sale", "checked_net", "checked_action", "updated_at"])


def _answered(case, action, sale_id) -> Case:
    """Confere a resposta sobre a venda parecida (`sale_id`: a que a tela mostrou). Ligar exige que ela ainda esteja
    sem pedido. Criar com uma parecida que a tela não mostrou volta para o dono responder."""
    if sale_id:
        Sale.objects.select_for_update().filter(pk=sale_id).first()
    options = similar_sales(case.order, _units(case), unnumbered_sales(case.order.channel))
    shown = next((sale for sale in options if sale.pk == sale_id), None)
    if shown is None and (options or action == LINK):
        raise ValidationError(CHANGED)
    return _similar(case, shown) if shown else case


def _unit_prices(case) -> dict:
    """Preço por unidade que sai do estoque. Arredonda para cima: o centavo a mais entra na taxa, e o líquido não
    muda."""
    return {
        product.pk: (value / units).quantize(CENTAVO, rounding=ROUND_CEILING) for product, units, value in case.products
    }


def _fill(case, *, net, ads_withheld, actor):
    order = case.order
    apply_order_values(
        sale_id=case.sale.pk, prices=_unit_prices(case), discount=order.seller_discount,
        shipping_cost=order.return_shipping, ads_withheld=ads_withheld, net=net, external_channel=order.channel,
        external_id=order.order_id, actor=actor,
    )


def _create(config, case, actor):
    """Venda nova, pela mesma porta da tela de Vendas: baixa estoque e a embalagem padrão, fica a receber."""
    order, prices = case.order, _unit_prices(case)
    withheld = rules.withheld_for(order.gross, config.ads_percent)
    net = order.net - withheld
    units = _units(case)
    supplies = defaultdict(int)
    for line in ProductSupply.objects.filter(product_id__in=units):
        supplies[line.supply_id] += line.quantity * units[line.product_id]
    gross = sum((prices[pk] * quantity for pk, quantity in units.items()), Decimal(0))
    sale = create_sale(data={
        "idempotency_key": uuid.uuid5(uuid.NAMESPACE_URL, f"jalapao:{order.channel}:{order.order_id}"),
        "channel": order.channel, "reference": order.order_id, "sold_on": timezone.localdate(order.ordered_at),
        "discount": order.seller_discount, "shipping_cost": order.return_shipping, "ads_withheld": withheld,
        "platform_fee": money(gross - order.seller_discount - order.return_shipping - withheld - net),
        "items": [
            {"product_id": pk, "quantity": quantity, "unit_price": prices[pk]} for pk, quantity in units.items()
        ],
        "supplies": [{"supply_id": pk, "quantity": quantity} for pk, quantity in supplies.items()],
    }, actor=actor)
    sale.external_channel, sale.external_id = order.channel, order.order_id
    sale.save(update_fields=["external_channel", "external_id", "updated_at"])
    return sale
