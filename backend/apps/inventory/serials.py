"""Casos de uso do número de série (specs 075 e 076): ler na saída, desfazer, "sem número", devolução e números gerados
na produção. O histórico (`SerialEvent`) só ganha linhas; nada é apagado."""

from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from apps.catalog.models import Product
from apps.inventory.domain.serials import next_serials, normalize_serial, sequence_of, serial_error
from apps.inventory.models import SaleSerial, SerialEvent, SerialUnit


def _day(sale):
    return sale.sold_on.strftime("%d/%m/%Y")


def _sale_name(sale):
    return sale.reference or sale.external_id or f"de {_day(sale)}"


def _open_links(sale, product_id):
    return SaleSerial.objects.filter(sale=sale, product_id=product_id, removed_at__isnull=True)


def _locked_item(sale_id, product_id):
    from apps.sales.models import Sale, SaleItem

    sale = Sale.objects.select_for_update().get(pk=sale_id)
    if sale.status != "confirmed" or sale.deleted_at:
        raise ValidationError({"serial": "Pedido cancelado ou excluído não recebe número de série."})
    item = SaleItem.objects.select_for_update().filter(sale=sale, product_id=product_id).first()
    if not item:
        raise ValidationError({"product_id": "Este produto não está no pedido."})
    return sale, item


def _has_room(sale, item):
    if _open_links(sale, item.product_id).count() + item.serials_skipped >= item.quantity:
        raise ValidationError(
            {"serial": f"Este pedido já tem os {item.quantity} números de {item.product_name}. Desfaça uma leitura antes."}
        )


def _active_sale(link):
    sale = link.sale
    return sale.status == "confirmed" and not sale.deleted_at


@transaction.atomic
def record_sale_serial(*, sale_id, product_id, serial, actor):
    """Liga a unidade ao pedido (075-C1..C4). O mesmo número no mesmo pedido devolve a ligação que já existe."""
    code = normalize_serial(serial)
    problem = serial_error(code)
    if problem:
        raise ValidationError({"serial": problem})
    sale, item = _locked_item(sale_id, product_id)
    units = list(SerialUnit.objects.select_for_update().select_related("product").filter(serial=code))
    unit = next((u for u in units if u.product_id == item.product_id), None)
    if not unit and units:
        raise ValidationError({"serial": f"Este número de série é de outro produto: {units[0].product.name}."})
    if unit:
        current = SaleSerial.objects.select_related("sale").filter(
            unit=unit, removed_at__isnull=True, returned_at__isnull=True,
        ).order_by("-created_at").first()
        if current and current.sale_id == sale.id:
            return current
        if unit.status == SerialUnit.Status.VOID:
            raise ValidationError({"serial": "Este número foi de uma produção cancelada e não pode ser vendido."})
        if current and _active_sale(current):
            raise ValidationError(
                {"serial": f"Este número já saiu no pedido {_sale_name(current.sale)}, em {_day(current.sale)}."}
            )
    _has_room(sale, item)
    if not unit:
        unit = SerialUnit.objects.create(
            product_id=item.product_id, serial=code, source=SerialUnit.Source.MANUFACTURER,
            status=SerialUnit.Status.SOLD,
        )
    else:
        unit.status = SerialUnit.Status.SOLD
        unit.save(update_fields=["status", "updated_at"])
    link = SaleSerial.objects.create(sale=sale, product_id=item.product_id, unit=unit, actor=actor)
    SerialEvent.objects.create(unit=unit, kind=SerialEvent.Kind.SALE, sale=sale, actor=actor)
    return link


def _only_this_reading(unit, link):
    return (
        unit.source == SerialUnit.Source.MANUFACTURER
        and not SaleSerial.objects.filter(unit=unit).exclude(pk=link.pk).exists()
        and not unit.events.exclude(kind=SerialEvent.Kind.SALE, sale_id=link.sale_id).exists()
    )


@transaction.atomic
def unlink_sale_serial(*, sale_id, link_id, actor):
    """Desfaz uma leitura errada (075-C5). Número do fabricante que só existia por esta leitura é apagado de vez (era
    engano, não uma unidade); com outro histórico, a ligação fica marcada e a unidade volta para a situação de antes."""
    link = SaleSerial.objects.select_for_update().select_related("unit").filter(pk=link_id, sale_id=sale_id).first()
    if not link or link.removed_at:
        raise ValidationError({"serial": "Esta leitura não está neste pedido."})
    if link.returned_at:
        raise ValidationError({"serial": "Esta unidade já voltou por devolução; a leitura fica no histórico."})
    unit = SerialUnit.objects.select_for_update().get(pk=link.unit_id)
    if _only_this_reading(unit, link):
        SerialEvent.objects.filter(unit=unit).delete()
        link.delete()
        unit.delete()
        return None
    link.removed_at = timezone.now()
    link.save(update_fields=["removed_at", "updated_at"])
    returned_before = unit.events.filter(kind=SerialEvent.Kind.RETURN).exists()
    unit.status = SerialUnit.Status.RETURNED if returned_before else SerialUnit.Status.AVAILABLE
    unit.save(update_fields=["status", "updated_at"])
    SerialEvent.objects.create(unit=unit, kind=SerialEvent.Kind.UNLINKED, sale_id=sale_id, actor=actor)
    return link


@transaction.atomic
def skip_serial(*, sale_id, product_id, actor, undo=False):
    """Unidade "sem número de série" (075-C6), ou desfazer."""
    sale, item = _locked_item(sale_id, product_id)
    if undo:
        if not item.serials_skipped:
            raise ValidationError({"product_id": "Nenhuma unidade está marcada sem número de série."})
        item.serials_skipped -= 1
    else:
        _has_room(sale, item)
        item.serials_skipped += 1
    item.save(update_fields=["serials_skipped", "updated_at"])
    return item


@transaction.atomic
def check_item_quantity(*, sale_id, product_id, quantity):
    """Correção do pedido (075-C12): a quantidade não fica abaixo dos números lidos; o "sem número" se ajusta."""
    from apps.sales.models import SaleItem

    read = SaleSerial.objects.filter(sale_id=sale_id, product_id=product_id, removed_at__isnull=True).count()
    if quantity < read:
        raise ValidationError(
            {"items": f"Este produto tem {read} números de série lidos no pedido. Desfaça as leituras antes de diminuir."}
        )
    SaleItem.objects.filter(sale_id=sale_id, product_id=product_id, serials_skipped__gt=quantity - read).update(
        serials_skipped=max(quantity - read, 0)
    )


@transaction.atomic
def register_return(*, unit_id, actor, notes=""):
    """Devolução da unidade (075-C9): só se ela saiu num pedido e ainda não voltou. Não mexe em estoque nem dinheiro."""
    unit = SerialUnit.objects.select_for_update().get(pk=unit_id)
    link = SaleSerial.objects.select_for_update().filter(
        unit=unit, removed_at__isnull=True, returned_at__isnull=True,
    ).order_by("-created_at").first()
    if not link:
        raise ValidationError({"serial": "Esta unidade não está registrada como vendida: não há devolução a registrar."})
    link.returned_at = timezone.now()
    link.save(update_fields=["returned_at", "updated_at"])
    unit.status = SerialUnit.Status.RETURNED
    unit.save(update_fields=["status", "updated_at"])
    SerialEvent.objects.create(
        unit=unit, kind=SerialEvent.Kind.RETURN, sale_id=link.sale_id, notes=(notes or "")[:300], actor=actor,
    )
    return unit


def generate_for_receipt(*, receipt, actor):
    """Números da produção (076-C1, C2), dentro da transação da entrada, com o produto já travado."""
    product = Product.objects.get(pk=receipt.product_id)
    prefix = product.sku or f"P{str(product.id)[:8].upper()}"
    taken = SerialUnit.objects.filter(product=product, source=SerialUnit.Source.GENERATED).values_list("serial", flat=True)
    last = max((n for n in (sequence_of(prefix, s) for s in taken) if n is not None), default=0)
    units = SerialUnit.objects.bulk_create([
        SerialUnit(product=product, serial=code, source=SerialUnit.Source.GENERATED,
                   status=SerialUnit.Status.AVAILABLE, receipt=receipt)
        for code in next_serials(prefix, last, receipt.quantity)
    ])
    SerialEvent.objects.bulk_create([
        SerialEvent(unit=unit, kind=SerialEvent.Kind.ENTRY, receipt=receipt, actor=actor) for unit in units
    ])
    return units


def void_for_receipt(*, receipt, actor):
    """Produção cancelada (076-C5): as unidades geradas que não saíram viram "entrada cancelada"."""
    units = list(SerialUnit.objects.select_for_update().filter(receipt=receipt, status=SerialUnit.Status.AVAILABLE))
    SerialUnit.objects.filter(pk__in=[u.pk for u in units]).update(status=SerialUnit.Status.VOID, updated_at=timezone.now())
    SerialEvent.objects.bulk_create([
        SerialEvent(unit=unit, kind=SerialEvent.Kind.VOID, receipt=receipt, actor=actor) for unit in units
    ])

