import hashlib
import json
from dataclasses import dataclass
from decimal import Decimal
from django.db import transaction, connection
from django.core.exceptions import ValidationError
from django.db.models import Q, Value
from django.db.models.functions import Replace, Trim, Upper
from django.utils import timezone
from apps.catalog.kits import parts_map
from apps.catalog.models import Product
from apps.common.domain.money import money
from apps.inventory.domain.costing import outgoing_value
from apps.sales.domain.totals import sale_totals
from apps.inventory.services import adjust_stock
from apps.inventory.models import Stock
from apps.inventory.services import outgoing_cost
from apps.finance.models import CashEntry
from apps.sales.models import Sale, SaleItem, SaleItemPart, SaleLabel, SaleRevision
from apps.supplies.services import (
    change_supplies_for_sale,
    consume_supplies_for_sale,
    estimate_supplies_cost,
    restore_supplies_for_sale,
)


def last_prices() -> list[dict]:
    """Último preço de venda de cada produto (spec 059), para sugerir no formulário: o geral e o de cada canal.
    Só vendas confirmadas e não excluídas; "última" é a de data de venda mais recente e, no empate, a registrada por
    último. O volume da loja é pequeno: uma consulta e o resto em Python (igual em Postgres e SQLite)."""
    rows = (
        # preço zero (venda antiga ou importada) não serve de sugestão
        SaleItem.objects.filter(sale__status="confirmed", sale__deleted_at__isnull=True, unit_price__gt=0)
        .order_by("-sale__sold_on", "-sale__created_at", "-created_at", "-id")
        .values_list("product_id", "unit_price", "sale__sold_on", "sale__channel")
    )
    result: dict = {}
    for product_id, unit_price, sold_on, channel in rows.iterator():
        price = {"unit_price": unit_price, "sold_on": sold_on, "channel": channel}
        entry = result.setdefault(product_id, {"product_id": product_id, "last": price, "by_channel": {}})
        entry["by_channel"].setdefault(channel, price)
    return list(result.values())


@dataclass(frozen=True)
class SaleQuote:
    products: dict
    item_costs: dict
    items_cost: Decimal
    discount: Decimal
    fee: Decimal
    shipping: Decimal
    ads_withheld: Decimal
    gross: Decimal
    net: Decimal
    sold_on: object
    # kit (spec 069): produto → [(peça, unidades, custo)], e o nome de cada peça
    part_costs: dict
    part_names: dict


def _kit_parts(kits, *, lock):
    """Peças dos kits, travadas na ordem do id. Kit sem peça ou com peça inativa não vende."""
    kit_lines = parts_map([kit.pk for kit in kits])
    for kit in kits:
        if not kit_lines.get(kit.pk):
            raise ValidationError({"items": f"O kit {kit.name} não tem peças. Cadastre as peças no produto."})
    ids = {part_id for lines in kit_lines.values() for part_id, _ in lines}
    query = Product.objects.filter(id__in=ids).order_by("id")
    parts = {p.id: p for p in (query.select_for_update() if lock else query)}
    for kit in kits:
        off = [parts[part_id].name for part_id, _ in kit_lines[kit.pk] if not parts[part_id].active]
        if off:
            raise ValidationError({"items": f"Peça inativa no kit {kit.name}: {', '.join(off)}."})
    return kit_lines, parts


def quote_sale(*, data, lock=False) -> SaleQuote:
    """Valida e calcula uma venda sem gravar nada (spec 048): produtos ativos e sem repetição, estoque suficiente,
    custo de saída de cada item pelo custo médio, bruto e líquido. `create_sale` usa esta mesma função dentro da
    transação (com `lock=True`, que trava os produtos), para a prévia e a venda nunca divergirem."""
    rows = data["items"]
    ids = [row["product_id"] for row in rows]
    if len(set(ids)) != len(ids):
        raise ValidationError({"items": "Agrupe o mesmo produto em uma única linha."})
    query = Product.objects.filter(id__in=ids).order_by("id")
    products = {p.id: p for p in (query.select_for_update() if lock else query)}
    if len(products) != len(ids) or any(not p.active for p in products.values()):
        raise ValidationError({"items": "Produto inexistente ou inativo."})
    kit_lines, parts = _kit_parts([p for p in products.values() if p.is_kit], lock=lock)
    # saldo simulado: um kit e a própria peça no mesmo pedido saem do mesmo estoque, na ordem dos itens
    stocks = {s.product_id: [s.quantity, s.value] for s in Stock.objects.filter(product_id__in=[*ids, *parts])}
    item_costs, part_costs = {}, {}
    for row in rows:
        product = products[row["product_id"]]
        lines = (
            [(part_id, quantity * row["quantity"]) for part_id, quantity in kit_lines[product.pk]]
            if product.is_kit else [(product.pk, row["quantity"])]
        )
        taken = []
        for product_id, units in lines:
            available, value = stocks.get(product_id, [0, Decimal(0)])
            if available < units:
                if product.is_kit:
                    message = (f"Estoque insuficiente para {parts[product_id].name}, peça do kit {product.name}. "
                               f"Disponível: {available}, precisa de {units}.")
                else:
                    message = f"Estoque insuficiente para {product.name}. Disponível: {available}."
                raise ValidationError({"quantity": message})
            cost = outgoing_value(available=available, value=value, quantity=units)
            stocks[product_id] = [available - units, value - cost]
            taken.append((product_id, units, cost))
        item_costs[product.pk] = sum((cost for _, _, cost in taken), Decimal(0))
        if product.is_kit:
            part_costs[product.pk] = taken
    discount, fee, shipping, ads_withheld = (
        data.get(key, Decimal(0)) for key in ("discount", "platform_fee", "shipping_cost", "ads_withheld")
    )
    totals = sale_totals(items=rows, discount=discount, fee=fee, shipping=shipping, ads_withheld=ads_withheld)
    sold_on = data.get("sold_on") or timezone.localdate()
    if sold_on > timezone.localdate():
        raise ValidationError({"sold_on": "A data do pedido não pode ser futura."})
    return SaleQuote(
        products=products, item_costs=item_costs, items_cost=sum(item_costs.values(), Decimal(0)),
        discount=discount, fee=fee, shipping=shipping, ads_withheld=ads_withheld, gross=totals.gross, net=totals.net,
        sold_on=sold_on, part_costs=part_costs, part_names={p.id: p.name for p in parts.values()},
    )


def preview_sale(*, data):
    """Prévia da venda (spec 048): os mesmos números da criação, mais o custo estimado dos insumos e os avisos de
    preço zero e abaixo do custo. Não grava nada nem baixa estoque."""
    quote = quote_sale(data=data)
    supplies_cost = estimate_supplies_cost(data.get("supplies") or [])
    profit = quote.net - quote.items_cost - supplies_cost
    warnings = []
    for row in data["items"]:
        unit_cost = money(quote.item_costs[row["product_id"]] / row["quantity"])
        if row["unit_price"] == 0:
            warnings.append({"product_id": str(row["product_id"]), "code": "preco_zero", "unit_cost": unit_cost})
        elif row["unit_price"] < unit_cost:
            warnings.append({"product_id": str(row["product_id"]), "code": "abaixo_do_custo", "unit_cost": unit_cost})
    return {
        "gross": quote.gross,
        "net": quote.net,
        "items_cost": quote.items_cost,
        "supplies_cost": supplies_cost,
        "profit": profit,
        "margin": (profit / quote.gross * 100).quantize(Decimal("0.1")) if quote.gross else None,
        "warnings": warnings,
    }


def _check_order_number(*, channel, reference, sale_id=None):
    """Venda de marketplace tem sempre o número do pedido, e cada número é de uma venda só (spec 063): é por ele que a
    importação reconhece a venda. Cancelada ou excluída não conta."""
    if channel not in Sale.MARKETPLACES:
        return
    if not reference:
        raise ValidationError({"reference": "Informe o número do pedido. Pedido de marketplace não é salvo sem ele."})
    same = Sale.objects.filter(status="confirmed", deleted_at__isnull=True).exclude(pk=sale_id).filter(
        Q(reference__iexact=reference) | Q(external_id__iexact=reference) | Q(label__order_id__iexact=reference)
    ).first()
    if same:
        raise ValidationError({"reference": (
            f"Já existe um pedido com o número {reference}, de {same.sold_on:%d/%m/%Y}, no canal "
            f"{same.get_channel_display()}."
        )})


@transaction.atomic
def create_sale(*, data, actor):
    if connection.vendor == "postgresql":
        lock_key = int.from_bytes(
            hashlib.sha256(str(data["idempotency_key"]).encode()).digest()[:8], "big", signed=True
        )
        with connection.cursor() as cursor:
            cursor.execute("SELECT pg_advisory_xact_lock(%s)", [lock_key])
    # The advisory lock serializes this request key without locking the user row.
    # Locking an actor would contend with ledger foreign keys during cancellation.
    digest = hashlib.sha256(json.dumps(data, sort_keys=True, default=str).encode()).hexdigest()
    existing = Sale.objects.filter(idempotency_key=data["idempotency_key"]).first()
    if existing:
        if existing.request_hash != digest or existing.actor_id != actor.id:
            raise ValidationError({"idempotency_key": "Chave já utilizada com outro conteúdo."})
        return existing
    quote = quote_sale(data=data, lock=True)
    rows, products, item_costs = data["items"], quote.products, quote.item_costs
    costs, discount, fee, shipping = quote.items_cost, quote.discount, quote.fee, quote.shipping
    gross, net, sold_on = quote.gross, quote.net, quote.sold_on
    label_order_id = data.get("label_order_id", "").strip()
    reference = data.get("reference", "").strip() or label_order_id
    _check_order_number(channel=data["channel"], reference=reference)
    sale = Sale.objects.create(
        channel=data["channel"],
        sold_on=sold_on,
        reference=reference,
        idempotency_key=data["idempotency_key"],
        request_hash=digest,
        gross=gross,
        discount=discount,
        platform_fee=fee,
        shipping_cost=shipping,
        ads_withheld=quote.ads_withheld,
        cost_total=costs,
        net=net,
        profit=net - costs,
        actor=actor,
    )
    for row in rows:
        product = products[row["product_id"]]
        item = SaleItem.objects.create(
            sale=sale,
            product=product,
            product_name=product.name,
            quantity=row["quantity"],
            unit_price=row["unit_price"],
            unit_cost=money(item_costs[product.id] / row["quantity"]),
            cost_total=item_costs[product.id],
        )
        if product.is_kit:
            # kit (spec 069): saem as peças, e a venda guarda o que saiu para devolver igual
            for part_id, units, cost in quote.part_costs[product.id]:
                adjust_stock(product_id=part_id, delta=-units, reason=f"Venda confirmada (kit {product.name})"[:240],
                             actor=actor, sale=sale)
                SaleItemPart.objects.create(item=item, product_id=part_id, product_name=quote.part_names[part_id],
                                            quantity=units, cost_total=cost)
            continue
        adjust_stock(
            product_id=product.id, delta=-row["quantity"], reason="Venda confirmada", actor=actor, sale=sale
        )
    # insumos usados (caixa, saco, etiqueta…): baixa só do que tem; o custo deles sai do lucro (spec 040)
    used = consume_supplies_for_sale(sale=sale, lines=data.get("supplies") or [], actor=actor)
    supplies_cost = sum((line.cost_total for line in used), Decimal(0))
    if supplies_cost:
        sale.supplies_cost = supplies_cost
        sale.profit = net - costs - supplies_cost
        sale.save(update_fields=["supplies_cost", "profit", "updated_at"])
    if data.get("zpl"):
        SaleLabel.objects.create(
            sale=sale,
            zpl=data["zpl"],
            source_name=data.get("label_filename", "").strip(),
            order_id=label_order_id,
            recipient_name=data.get("label_name", "").strip(),
            recipient_city=data.get("label_city", "").strip(),
            recipient_state=data.get("label_state", "").strip(),
            actor=actor,
        )
    return sale


@transaction.atomic
def save_sale_label(*, sale_id, data, actor):
    sale = Sale.objects.select_for_update().get(pk=sale_id)
    if sale.deleted_at:
        raise ValidationError({"status": "Pedido excluído não pode receber uma nova etiqueta."})
    label, _ = SaleLabel.objects.update_or_create(
        sale=sale,
        defaults={
            "zpl": data["zpl"],
            "source_name": data.get("source_name", "").strip(),
            "order_id": data.get("order_id", "").strip(),
            "recipient_name": data.get("recipient_name", "").strip(),
            "recipient_city": data.get("recipient_city", "").strip(),
            "recipient_state": data.get("recipient_state", "").strip(),
            "actor": actor,
        },
    )
    if not sale.reference and label.order_id:
        sale.reference = label.order_id
        sale.save(update_fields=["reference", "updated_at"])
    return label


# trocas comuns da leitura da etiqueta (spec 072): a letra vira o número parecido
READ_SWAPS = {"S": "5", "O": "0", "I": "1", "L": "1", "B": "8", "Z": "2"}


def read_key(text):
    """Número do pedido sem as trocas comuns da leitura: S e 5, O e 0, I e L e 1, B e 8, Z e 2 viram a mesma coisa."""
    return "".join(READ_SWAPS.get(char, char) for char in text.strip().upper())


def _read_key_expression(field):
    expression = Upper(Trim(field))
    for letter, digit in READ_SWAPS.items():
        expression = Replace(expression, Value(letter), Value(digit))
    return expression


@transaction.atomic
def attach_label_by_order(*, order_id, zpl, source_name, actor):
    """Etiqueta em lote (specs 071 e 072): guarda no pedido com este número, só quando ele é de exatamente um pedido
    confirmado e ainda sem etiqueta. O número exato vence; sem ele, vale o que só difere pelas trocas comuns da leitura,
    se for um pedido só. O que não bate volta para o dono escolher."""
    number = order_id.strip().upper()
    found = []
    if number:
        open_sales = Sale.objects.filter(status="confirmed", deleted_at__isnull=True)
        found = list(
            open_sales.alias(typed=Upper(Trim("reference")), external=Upper(Trim("external_id")),
                             on_label=Upper(Trim("label__order_id")))
            .filter(Q(typed=number) | Q(external=number) | Q(on_label=number))
            .values_list("pk", flat=True).distinct()[:2]
        )
        if not found:
            key = read_key(number)
            found = list(
                open_sales.alias(typed=_read_key_expression("reference"), external=_read_key_expression("external_id"))
                .filter(Q(typed=key) | Q(external=key))
                .values_list("pk", flat=True).distinct()[:2]
            )
    if len(found) != 1:
        return {"status": "not_found" if not found else "ambiguous", "sale": None}
    sale = Sale.objects.select_for_update().get(pk=found[0])
    if SaleLabel.objects.filter(sale=sale).exists():
        return {"status": "has_label", "sale": sale}
    # a etiqueta leva o número do pedido, não o que a leitura achou
    real = sale.reference.strip().upper() if read_key(sale.reference) == read_key(number) else ""
    real = real or (sale.external_id.strip().upper() if read_key(sale.external_id) == read_key(number) else number)
    save_sale_label(sale_id=sale.pk, data={"zpl": zpl, "source_name": source_name, "order_id": real}, actor=actor)
    return {"status": "saved", "sale": sale}


def receipt_day(sale):
    """Dia em que o dinheiro da venda entrou no Caixa (spec 044): a data do lançamento de recebimento, que pode ser
    anterior ao clique; venda de líquido zero não tem lançamento e vale o dia do clique."""
    return sale.received_on or timezone.localdate(sale.received_at)


RECEIPT = "Recebimento de venda"


@transaction.atomic
def receive_sale(*, sale_id, actor, received_on=None):
    sale = Sale.objects.select_for_update().get(pk=sale_id)
    if sale.status == "cancelled":
        raise ValidationError({"status": "Pedido cancelado não pode ser recebido."})
    if not sale.received_at:
        # "Recebido em" (spec 044): o dinheiro pode ter caído antes do clique; não no futuro nem antes da venda
        received_on = received_on or timezone.localdate()
        if received_on > timezone.localdate():
            raise ValidationError({"received_on": "O recebimento não pode ter data futura."})
        if received_on < sale.sold_on:
            raise ValidationError({"received_on": "O recebimento não pode ser antes da data do pedido."})
        before = _snapshot(sale)
        sale.received_at, sale.received_on = timezone.now(), received_on
        sale.save(update_fields=["received_at", "received_on", "updated_at"])
        revision = None
        if CashEntry.objects.filter(sale=sale, direction="in", sale_revision__isnull=True).exists():
            # recebido de novo depois de desfeito (spec 067): fica ligado ao histórico, como as correções
            revision = SaleRevision.objects.create(
                sale=sale, actor=actor, action="edit", before=before, after=_snapshot(sale)
            )
        if sale.net > 0:
            CashEntry.objects.create(
                direction="in", amount=sale.net, description=RECEIPT, occurred_on=received_on, sale=sale,
                sale_revision=revision, actor=actor,
            )
    return sale


@transaction.atomic
def undo_receipt(*, sale_id, actor):
    """Volta o pedido para A receber (spec 067). O valor sai do Caixa no dia em que tinha entrado, para os meses
    ficarem certos; o recebimento e o estorno continuam no histórico."""
    sale = Sale.objects.select_for_update().get(pk=sale_id)
    if sale.status != "confirmed" or sale.deleted_at:
        raise ValidationError({"status": "Pedido cancelado ou excluído não pode voltar para A receber."})
    if not sale.received_at:
        return sale
    before, day = _snapshot(sale), receipt_day(sale)
    sale.received_at = sale.received_on = None
    sale.save(update_fields=["received_at", "received_on", "updated_at"])
    revision = SaleRevision.objects.create(sale=sale, actor=actor, action="edit", before=before, after=_snapshot(sale))
    if sale.net > 0:
        CashEntry.objects.create(
            direction="out", amount=sale.net, description="Recebimento desfeito", occurred_on=day, sale=sale,
            sale_revision=revision, actor=actor,
        )
    return sale


@transaction.atomic
def settle_sale(*, sale_id, amount, paid_on, keep_withheld, actor):
    """Deixa o pedido recebido com o valor e a data que o marketplace pagou (spec 067). A diferença para o líquido
    entra na taxa. No já recebido, o lançamento muda de data e a diferença vai para o Caixa; o antes fica no
    histórico. Sem `keep_withheld`, a recarga de Ads retida é zerada: o pagamento mostrou que ela não existiu."""
    sale = Sale.objects.select_for_update().get(pk=sale_id)
    if sale.status != "confirmed" or sale.deleted_at:
        raise ValidationError({"status": "Pedido cancelado ou excluído não pode ser recebido."})
    if paid_on < sale.sold_on:
        raise ValidationError({"received_on": "O pagamento é de antes da data do pedido. Corrija a data do pedido."})
    before, old_net = _snapshot(sale), sale.net
    withheld = sale.ads_withheld if keep_withheld else Decimal(0)
    fee = money(sale.gross - sale.discount - sale.shipping_cost - withheld - amount)
    if amount <= 0 or fee < 0:
        raise ValidationError({"net": "O valor pago não cabe no pedido. Confira os valores dele."})
    sale.ads_withheld, sale.platform_fee, sale.net = withheld, fee, amount
    sale.profit = amount - sale.cost_total - sale.supplies_cost
    received = sale.received_at is not None
    if received and sale.received_on != paid_on:
        receipt = CashEntry.objects.filter(sale=sale, description=RECEIPT).order_by("-created_at").first()
        if receipt:
            receipt.occurred_on = paid_on
            receipt.save(update_fields=["occurred_on", "updated_at"])
        sale.received_on = paid_on
    sale.save(update_fields=["ads_withheld", "platform_fee", "net", "profit", "received_on", "updated_at"])
    after = _snapshot(sale)
    if after != before:
        revision = SaleRevision.objects.create(sale=sale, actor=actor, action="edit", before=before, after=after)
        _cash_correction(sale, revision, old_net, actor, on=paid_on)
    return sale if received else receive_sale(sale_id=sale.pk, actor=actor, received_on=paid_on)


@transaction.atomic
def cancel_sale(*, sale_id, actor):
    sale = Sale.objects.select_for_update().get(pk=sale_id)
    if sale.status == "cancelled":
        return sale
    back = []
    for item in sale.items.prefetch_related("parts"):
        # item de kit devolve as peças que saíram, não a lista atual do kit (spec 069)
        parts = list(item.parts.all())
        back += [(p.product_id, p.quantity, p.cost_total) for p in parts] or [(item.product_id, item.quantity, item.cost_total)]
    for product_id, units, cost in sorted(back, key=lambda line: str(line[0])):
        adjust_stock(
            product_id=product_id,
            delta=units,
            reason="Cancelamento de venda",
            actor=actor,
            sale=sale,
            total_cost=cost,
        )
    restore_supplies_for_sale(sale=sale, actor=actor)
    if sale.received_at and sale.net > 0:
        CashEntry.objects.create(
            direction="out",
            amount=sale.net,
            description="Estorno de venda",
            occurred_on=timezone.localdate(),
            sale=sale,
            actor=actor,
        )
    sale.status = "cancelled"
    sale.cancelled_at = timezone.now()
    sale.save(update_fields=["status", "cancelled_at", "updated_at"])
    return sale


def _snapshot(sale):
    fields = ("channel", "sold_on", "reference", "external_channel", "external_id", "gross", "discount",
              "platform_fee", "shipping_cost", "ads_withheld", "net", "profit", "cost_total", "supplies_cost", "status",
              "received_at", "received_on", "cancelled_at", "deleted_at")
    result = {name: str(getattr(sale, name)) if getattr(sale, name) is not None else None for name in fields}
    result["items"] = [_item_snapshot(item) for item in sale.items.prefetch_related("parts").order_by("id")]
    # insumos da venda (spec 042): a correção deles também fica no histórico
    result["supplies"] = [
        {"supply": str(line.supply_id), "supply_name": line.supply_name, "requested": line.requested,
         "taken": line.taken, "zero_cost_qty": line.zero_cost_qty, "cost_total": str(line.cost_total)}
        for line in sale.supply_lines.order_by("supply_id")
    ]
    return result


def _item_snapshot(item):
    result = {"id": str(item.id), "product": str(item.product_id), "product_name": item.product_name,
              "quantity": item.quantity, "unit_price": str(item.unit_price), "cost_total": str(item.cost_total)}
    parts = list(item.parts.all())
    if parts:
        result["parts"] = [{"product": str(p.product_id), "product_name": p.product_name, "quantity": p.quantity,
                            "cost_total": str(p.cost_total)} for p in parts]
    return result


def _edit_items(sale, rows, remove_ids, actor):
    """Corrige os itens da venda (spec 030 e 042) e devolve os itens que ficaram.

    Cada linha é um item existente (`id`, com preço e, opcional, quantidade) ou um produto novo (`product_id`,
    quantidade e preço). `remove_ids` tira itens. Unidades a menos voltam ao estoque pelo custo proporcional do
    item; unidades a mais saem pelo custo médio atual. Sem estoque, `adjust_stock` recusa e a transação inteira
    volta. Devoluções acontecem antes das saídas."""
    items = {item.id: item for item in sale.items.select_for_update().order_by("id")}
    existing = [row for row in rows if row.get("id")]
    new = [row for row in rows if not row.get("id")]
    touched = [row["id"] for row in existing] + list(remove_ids)
    if len(set(touched)) != len(touched) or any(i not in items for i in touched):
        raise ValidationError({"items": "Item repetido ou que não pertence a este pedido."})
    # spec 059: preço zero não entra pela correção. Item que já estava a zero (venda antiga ou importada do Mercado
    # Livre) pode seguir assim, para corrigir só a data ou a taxa; mudar o preço para zero ou item novo a zero, não.
    for index, row in enumerate(rows):
        if row["unit_price"] <= 0 and (not row.get("id") or items[row["id"]].unit_price != row["unit_price"]):
            raise ValidationError({f"items.{index}.unit_price": "Informe o preço de venda (maior que zero)."})
    removed = set(remove_ids)
    kept_products = {item.product_id for item in items.values() if item.id not in removed}
    new_ids = [row["product_id"] for row in new]
    if len(set(new_ids)) != len(new_ids) or kept_products & set(new_ids):
        raise ValidationError({"items": "O mesmo produto não pode aparecer duas vezes no pedido."})
    if any(row.get("quantity") is None for row in new):
        raise ValidationError({"items": "Informe a quantidade do produto novo."})
    if len(items) - len(removed) + len(new) == 0:
        raise ValidationError({"items": "O pedido precisa ter pelo menos um item."})
    products = {}
    if new_ids:
        products = {p.id: p for p in Product.objects.select_for_update().filter(id__in=new_ids).order_by("id")}
        if len(products) != len(new_ids) or any(not p.active for p in products.values()):
            raise ValidationError({"items": "Produto inexistente ou inativo."})
    kit_lines, part_products = _kit_parts([p for p in products.values() if p.is_kit], lock=True)

    def give_back(item, units):
        parts = list(item.parts.all())
        if parts:
            # kit (spec 069): devolve a mesma proporção de cada peça que saiu
            for part in parts:
                count = part.quantity * units // item.quantity
                value = part.cost_total if units == item.quantity else money(part.cost_total * units / item.quantity)
                adjust_stock(product_id=part.product_id, delta=count, reason="Correção de venda", actor=actor,
                             sale=sale, total_cost=value)
                part.quantity -= count
                part.cost_total = money(part.cost_total - value)
                if part.quantity:
                    part.save(update_fields=["quantity", "cost_total", "updated_at"])
                else:
                    part.delete()
            item.cost_total = sum((p.cost_total for p in parts if p.quantity), Decimal(0))
            item.quantity -= units
            return
        value = item.cost_total if units == item.quantity else money(item.cost_total * units / item.quantity)
        adjust_stock(
            product_id=item.product_id, delta=units, reason="Correção de venda", actor=actor, sale=sale,
            total_cost=value,
        )
        item.cost_total = money(item.cost_total - value)
        item.quantity -= units

    def take(product_id, units):
        cost = outgoing_cost(Stock.objects.get(product_id=product_id), units)
        adjust_stock(product_id=product_id, delta=-units, reason="Correção de venda", actor=actor, sale=sale)
        return cost

    def grow_kit(item, units):
        """Mais kits no mesmo item: as peças saem na proporção que o item já tem."""
        added = Decimal(0)
        for part in sorted(item.parts.all(), key=lambda p: str(p.product_id)):
            count = part.quantity // item.quantity * units
            cost = take(part.product_id, count)
            part.quantity += count
            part.cost_total = money(part.cost_total + cost)
            part.save(update_fields=["quantity", "cost_total", "updated_at"])
            added += cost
        return added

    # 1) devoluções: itens removidos e quantidades menores
    from apps.inventory.serials import check_item_quantity

    for item_id in sorted(removed, key=str):
        check_item_quantity(sale_id=sale.id, product_id=items[item_id].product_id, quantity=0)
        give_back(items[item_id], items[item_id].quantity)
        items.pop(item_id).delete()
    grow = []
    for row in sorted(existing, key=lambda r: str(r["id"])):
        item = items[row["id"]]
        item.unit_price = row["unit_price"]
        quantity = row.get("quantity", item.quantity)
        if quantity < item.quantity:
            check_item_quantity(sale_id=sale.id, product_id=item.product_id, quantity=quantity)
            give_back(item, item.quantity - quantity)
        elif quantity > item.quantity:
            grow.append((item, quantity - item.quantity))
    # 2) saídas: quantidades maiores e produtos novos
    for item, units in grow:
        cost = grow_kit(item, units) if item.parts.exists() else take(item.product_id, units)
        item.cost_total = money(item.cost_total + cost)
        item.quantity += units
    for item in items.values():
        item.unit_cost = money(item.cost_total / item.quantity)
        item.save(update_fields=["quantity", "unit_price", "unit_cost", "cost_total", "updated_at"])
    for row in sorted(new, key=lambda r: str(r["product_id"])):
        product = products[row["product_id"]]
        if product.is_kit:
            taken = [(part_id, quantity * row["quantity"]) for part_id, quantity in kit_lines[product.pk]]
            taken = [(part_id, units, take(part_id, units)) for part_id, units in taken]
            cost = sum((value for _, _, value in taken), Decimal(0))
        else:
            cost = take(product.id, row["quantity"])
        created = SaleItem.objects.create(
            sale=sale, product=product, product_name=product.name, quantity=row["quantity"],
            unit_price=row["unit_price"], unit_cost=money(cost / row["quantity"]), cost_total=cost,
        )
        if product.is_kit:
            SaleItemPart.objects.bulk_create([
                SaleItemPart(item=created, product_id=part_id, product_name=part_products[part_id].name,
                             quantity=units, cost_total=value)
                for part_id, units, value in taken
            ])
        items[created.id] = created
    return sorted(items.values(), key=lambda item: str(item.id))


def _cash_correction(sale, revision, old_net, actor, on=None):
    """Diferença de líquido de uma venda já recebida: um lançamento no Caixa, hoje ou em `on`, ligado à correção."""
    difference = sale.net - old_net
    if sale.received_at and difference:
        CashEntry.objects.create(
            sale=sale, sale_revision=revision, actor=actor, direction="in" if difference > 0 else "out",
            amount=abs(difference), occurred_on=on or timezone.localdate(),
            description="Correção de valor de venda",
        )


@transaction.atomic
def edit_sale(*, sale_id, data, actor):
    sale = Sale.objects.select_for_update().get(pk=sale_id)
    digest = hashlib.sha256(json.dumps(data, sort_keys=True, default=str).encode()).hexdigest()
    previous = sale.revisions.filter(request_key=data["request_key"]).first()
    if previous:
        if previous.request_hash != digest or previous.actor_id != actor.id:
            raise ValidationError({"request_key": "Chave já utilizada com outro conteúdo."})
        return sale
    if sale.status != "confirmed" or sale.deleted_at:
        raise ValidationError({"status": "Pedido cancelado ou excluído não pode ser editado."})
    if sale.updated_at != data["expected_updated_at"]:
        raise ValidationError({"version": "Este pedido mudou. Feche e abra a edição para carregar os valores atuais."})
    if sale.received_at and not actor.has_perm("finance.add_cashentry"):
        from django.core.exceptions import PermissionDenied
        raise PermissionDenied("Sem permissão para corrigir o caixa de um pedido recebido.")
    before, old_net = _snapshot(sale), sale.net
    items = _edit_items(sale, data.get("items", []), data.get("remove_items", []), actor)
    if "supplies" in data:
        # insumos corrigidos só pela diferença (spec 042)
        lines = change_supplies_for_sale(sale=sale, lines=data["supplies"], actor=actor)
        sale.supplies_cost = sum((line.cost_total for line in lines), Decimal(0))
    if "sold_on" in data:
        if data["sold_on"] > timezone.localdate():
            raise ValidationError({"sold_on": "A data do pedido não pode ser futura."})
        # venda recebida não pode ter data depois do recebimento (spec 044)
        if sale.received_at and data["sold_on"] > receipt_day(sale):
            raise ValidationError({"sold_on": "A data do pedido não pode ser depois do recebimento."})
        sale.sold_on = data["sold_on"]
    for field in ("channel", "reference", "discount", "platform_fee", "shipping_cost", "ads_withheld"):
        if field in data:
            setattr(sale, field, data[field])
    sale.reference = sale.reference.strip()
    _check_order_number(channel=sale.channel, reference=sale.reference, sale_id=sale.pk)
    totals = sale_totals(
        items=[{"quantity": item.quantity, "unit_price": item.unit_price} for item in items],
        discount=sale.discount, fee=sale.platform_fee, shipping=sale.shipping_cost,
        ads_withheld=sale.ads_withheld,
    )
    sale.gross, sale.net = totals.gross, totals.net
    sale.cost_total = sum((item.cost_total for item in items), Decimal(0))
    sale.profit = totals.net - sale.cost_total - sale.supplies_cost
    sale.save(update_fields=["channel", "reference", "discount", "platform_fee", "shipping_cost", "ads_withheld",
                             "sold_on", "gross", "net", "cost_total", "supplies_cost", "profit", "updated_at"])
    revision = SaleRevision.objects.create(
        sale=sale, actor=actor, action="edit", before=before, after=_snapshot(sale),
        request_key=data["request_key"], request_hash=digest,
    )
    _cash_correction(sale, revision, old_net, actor)
    return sale


@transaction.atomic
def apply_order_values(
    *, sale_id, prices, discount, shipping_cost, ads_withheld, net, external_channel, external_id, actor
):
    """Completa uma venda já registrada com os valores do pedido do marketplace (spec 063): preço de cada produto
    (`prices`, por id do produto), desconto, frete e recarga de Ads retida. Itens, quantidades, custo e estoque não
    mudam. A taxa fecha a conta para o líquido escolhido (`net`): com o líquido atual da venda, lucro e caixa ficam
    como estão; com outro, a diferença de venda recebida vai para o Caixa, como na correção manual. O antes e depois
    fica no histórico. Quem chama trava o pedido e não repete a aplicação."""
    sale = Sale.objects.select_for_update().get(pk=sale_id)
    if sale.status != "confirmed" or sale.deleted_at:
        raise ValidationError({"status": "Pedido cancelado ou excluído na sua loja não pode receber os valores do marketplace."})
    if sale.external_id and (sale.external_channel, sale.external_id) != (external_channel, external_id):
        raise ValidationError({"external_id": "Este pedido da sua loja já está ligado a outro pedido do marketplace."})
    items = list(sale.items.select_for_update().order_by("id"))
    if {item.product_id for item in items} != set(prices):
        raise ValidationError({"items": "Os produtos do pedido na sua loja não são os do marketplace."})
    before, old_net = _snapshot(sale), sale.net
    gross = money(sum(prices[item.product_id] * item.quantity for item in items))
    fee = money(gross - discount - shipping_cost - ads_withheld - net)
    if fee < 0:
        raise ValidationError({"platform_fee": "O líquido escolhido passa do valor do pedido."})
    totals = sale_totals(
        items=[{"quantity": item.quantity, "unit_price": prices[item.product_id]} for item in items],
        discount=discount, fee=fee, shipping=shipping_cost, ads_withheld=ads_withheld,
    )
    for item in items:
        item.unit_price = prices[item.product_id]
        item.save(update_fields=["unit_price", "updated_at"])
    sale.gross, sale.net = totals.gross, totals.net
    sale.discount, sale.platform_fee, sale.shipping_cost = discount, fee, shipping_cost
    sale.ads_withheld = ads_withheld
    sale.profit = totals.net - sale.cost_total - sale.supplies_cost
    sale.external_channel, sale.external_id = external_channel, external_id
    sale.reference = sale.reference or external_id
    sale.save(update_fields=["gross", "net", "discount", "platform_fee", "shipping_cost", "ads_withheld", "profit",
                             "external_channel", "external_id", "reference", "updated_at"])
    revision = SaleRevision.objects.create(
        sale=sale, actor=actor, action="edit", before=before, after=_snapshot(sale),
    )
    _cash_correction(sale, revision, old_net, actor)
    return sale


@transaction.atomic
def delete_sale(*, sale_id, actor):
    sale = Sale.objects.select_for_update().get(pk=sale_id)
    if sale.deleted_at:
        return sale
    before = _snapshot(sale)
    sale = cancel_sale(sale_id=sale.id, actor=actor)
    sale.deleted_at = timezone.now()
    sale.save(update_fields=["deleted_at", "updated_at"])
    SaleRevision.objects.create(sale=sale, actor=actor, action="delete", before=before, after=_snapshot(sale))
    return sale
