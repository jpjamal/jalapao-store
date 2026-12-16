"""Casos de uso do estoque de insumos (spec 024, etapa 2). Toda escrita de saldo passa por
`adjust_supply_stock`; compra, pagamento e cancelamento reaproveitam o mesmo molde das entradas de
produto, sem custo médio: o estoque de insumo guarda só a quantidade.

Custo na venda (spec 040): cada insumo tem um custo unitário (o da última compra ou do último ajuste de
entrada com custo) e o saldo tem uma parte **sem custo** (`SupplyStock.uncosted`): unidades cuja compra
já entrou como despesa no Resultado do negócio, entradas sem custo e o saldo anterior à spec 040. Toda
saída consome a parte sem custo primeiro. Assim o mesmo custo nunca conta duas vezes.

Produção (spec 041): o filamento é contado em gramas (a compra continua em rolos e entra como rolos × peso
do rolo) e a produção de uma peça 3D dá baixa no filamento e nos componentes dela. Esse consumo não mexe no
lucro de venda nenhuma: o custo deles já está no custo da peça."""

import hashlib
import json
from decimal import ROUND_CEILING, ROUND_HALF_UP, Decimal

from django.core.exceptions import ValidationError
from django.db import connection, transaction
from django.utils import timezone

from apps.common.domain.money import money
from apps.supplies.domain.pricing import check_amount
from apps.supplies.models import (
    ProductionSupply,
    ProductSupply,
    SaleSupply,
    Supply,
    SupplyMovement,
    SupplyReceipt,
    SupplyStock,
)

LIMITE_QUANTIDADE = 2147483647


def roll_grams(supply, rolls):
    """Gramas que `rolls` rolos deste filamento põem no saldo (spec 041)."""
    return int((Decimal(rolls) * Decimal(supply.roll_weight_g)).to_integral_value(rounding=ROUND_HALF_UP))


@transaction.atomic
def adjust_supply_stock(
    *, supply_id, delta, reason, actor, receipt=None, sale=None, production=None, allow_inactive=False,
    uncosted=None, unit_cost=None, finished=False,
):
    """Muda o saldo de um insumo e grava o movimento. Nunca deixa o saldo negativo.

    `uncosted` é quanto muda a parte sem custo do saldo. Sem ele, entrada é sem custo e saída consome a
    parte sem custo primeiro."""
    supply = Supply.objects.select_for_update().get(pk=supply_id)
    stock, _ = SupplyStock.objects.get_or_create(supply=supply)
    if not delta or not (reason or "").strip():
        raise ValidationError({"reason": "Informe um motivo e uma quantidade diferente de zero."})
    if delta > 0 and not supply.active and not allow_inactive:
        raise ValidationError({"supply": f"O insumo {supply.name} está inativo e não recebe entradas."})
    if stock.quantity + delta < 0:
        raise ValidationError(
            {"quantity": f"Saldo insuficiente de {supply.name}. Disponível: {stock.quantity}."}
        )
    if stock.quantity + delta > LIMITE_QUANTIDADE:
        raise ValidationError({"quantity": "Quantidade acima do limite suportado."})
    if uncosted is None:
        uncosted = delta if delta > 0 else -min(stock.uncosted, -delta)
    stock.quantity += delta
    # a parte sem custo nunca passa do saldo nem fica negativa
    stock.uncosted = max(0, min(stock.quantity, stock.uncosted + uncosted))
    stock.version += 1
    stock.save(update_fields=["quantity", "uncosted", "version"])
    return SupplyMovement.objects.create(
        supply=supply,
        delta=delta,
        balance_after=stock.quantity,
        reason=reason.strip(),
        unit_cost=unit_cost,
        finished=finished,
        actor=actor,
        receipt=receipt,
        sale=sale,
        production=production,
    )


@transaction.atomic
def finish_supply_unit(*, supply_id, expected_quantity, actor):
    """"Acabou" (spec 062): tira do saldo a unidade usada até o fim. Não toca no caixa: a despesa já entrou na
    compra paga. `expected_quantity` é o saldo que a tela mostrava; se mudou, recusa, para um clique repetido
    não tirar duas unidades."""
    supply = Supply.objects.select_for_update().get(pk=supply_id)
    if not supply.category.used_until_empty:
        raise ValidationError({"supply": f"A categoria de {supply.name} não é de usar até acabar."})
    stock, _ = SupplyStock.objects.get_or_create(supply=supply)
    if stock.quantity != expected_quantity:
        raise ValidationError(
            {"quantity": f"O saldo de {supply.name} mudou para {stock.quantity}. Atualize a lista e confira."}
        )
    return adjust_supply_stock(supply_id=supply.id, delta=-1, reason="Acabou", actor=actor, finished=True)


@transaction.atomic
def register_supply_adjustment(*, supply_id, delta, reason, actor, unit_cost=None):
    """Baixa ou ajuste feito à mão (spec 024). Ajuste de **entrada com custo unitário** (spec 040), por
    exemplo embalagens que já estavam em casa: entra com esse custo nas vendas e vira o custo do insumo,
    sem tocar no caixa. Sem custo, a entrada sai nas vendas sem custo. No filamento a quantidade é em
    gramas e não há custo no ajuste: o preço dele é o do rolo (spec 041)."""
    if unit_cost is not None and delta <= 0:
        raise ValidationError({"unit_cost": "Custo unitário só vale para entrada (quantidade positiva)."})
    if unit_cost is not None and Supply.objects.filter(pk=supply_id, category__is_filament=True).exists():
        raise ValidationError({"unit_cost": "Filamento não tem custo no ajuste: o preço dele é o do rolo."})
    if unit_cost is not None:
        check_amount(unit_cost)
    movement = adjust_supply_stock(
        supply_id=supply_id,
        delta=delta,
        reason=reason,
        actor=actor,
        uncosted=0 if unit_cost is not None else None,
        unit_cost=money(unit_cost) if unit_cost is not None else None,
    )
    if unit_cost is not None:
        Supply.objects.filter(pk=supply_id).update(unit_cost=money(unit_cost), updated_at=timezone.now())
    return movement


@transaction.atomic
def create_supply_receipt(*, data, actor):
    """Registra a compra de um insumo: entra no saldo na hora e fica a pagar. O custo unitário da compra
    vira o custo do insumo nas vendas (o último preço pago); no filamento, também o preço do rolo."""
    if connection.vendor == "postgresql":
        key = int.from_bytes(
            hashlib.sha256(("supply-receipt:" + str(data["idempotency_key"])).encode()).digest()[:8],
            "big",
            signed=True,
        )
        with connection.cursor() as cursor:
            cursor.execute("SELECT pg_advisory_xact_lock(%s)", [key])
    digest = hashlib.sha256(json.dumps(data, sort_keys=True, default=str).encode()).hexdigest()
    existing = SupplyReceipt.objects.filter(idempotency_key=data["idempotency_key"]).first()
    if existing:
        if existing.request_hash != digest or existing.actor_id != actor.id:
            raise ValidationError({"idempotency_key": "Chave já utilizada com outro conteúdo."})
        return existing
    supply = (
        Supply.objects.select_for_update()
        .select_related("category")
        .filter(pk=data["supply_id"], active=True)
        .first()
    )
    if not supply:
        raise ValidationError({"supply_id": "Insumo inexistente ou inativo."})
    if data["quantity"] <= 0:
        raise ValidationError({"quantity": "Informe uma quantidade positiva."})
    check_amount(data["unit_cost"])
    total = money(data["unit_cost"] * data["quantity"])
    check_amount(total)
    fields = {k: v for k, v in data.items() if k != "supply_id"}
    receipt = SupplyReceipt.objects.create(
        **fields,
        supply=supply,
        supply_name=supply.name,
        total=total,
        counts_as_expense_snapshot=supply.category.counts_as_expense,
        request_hash=digest,
        previous_roll_price=supply.roll_price if supply.category.is_filament else None,
        previous_unit_cost=supply.unit_cost,
        actor=actor,
    )
    # filamento é comprado em rolos e guardado em gramas (spec 041)
    entra = roll_grams(supply, receipt.quantity) if supply.category.is_filament else receipt.quantity
    # compra que já conta como despesa no Resultado do negócio entra sem custo para as vendas (spec 040)
    adjust_supply_stock(
        supply_id=supply.id,
        delta=entra,
        reason=f"Compra de insumo: {receipt.reference or 'entrada de estoque'}",
        actor=actor,
        receipt=receipt,
        uncosted=entra if receipt.counts_as_expense_snapshot else 0,
    )
    supply.unit_cost = money(data["unit_cost"])
    update = ["unit_cost", "updated_at"]
    if supply.category.is_filament:
        supply.roll_price = money(data["unit_cost"])
        update.append("roll_price")
    supply.save(update_fields=update)
    return receipt


@transaction.atomic
def pay_supply_receipt(*, receipt_id, occurred_on, actor):
    """Paga a compra: uma única saída no caixa com o total, na data informada."""
    from apps.finance.models import CashEntry

    receipt = SupplyReceipt.objects.select_for_update().get(pk=receipt_id)
    if receipt.status == SupplyReceipt.Status.CANCELLED:
        raise ValidationError({"status": "Compra cancelada não pode ser paga."})
    if occurred_on > timezone.localdate():
        raise ValidationError({"occurred_on": "Pagamento não pode ter data futura."})
    if not receipt.paid_at:
        if receipt.total > 0:
            CashEntry.objects.create(
                direction="out",
                amount=receipt.total,
                supply_receipt=receipt,
                occurred_on=occurred_on,
                actor=actor,
                description=f"Insumo: {receipt.supply_name}"[:240],
            )
        receipt.paid_at = timezone.now()
        receipt.save(update_fields=["paid_at", "updated_at"])
    return receipt


@transaction.atomic
def cancel_supply_receipt(*, receipt_id, actor):
    """Cancela uma compra de insumo lançada errada, sem apagar nada. Só vale enquanto ela for a
    última movimentação do insumo; compra paga gera um estorno de entrada no caixa."""
    from apps.finance.models import CashEntry

    receipt = SupplyReceipt.objects.select_for_update().get(pk=receipt_id)
    if receipt.status == SupplyReceipt.Status.CANCELLED:
        return receipt
    supply = Supply.objects.select_for_update().get(pk=receipt.supply_id)
    entry = SupplyMovement.objects.filter(receipt=receipt).first()
    later = (
        SupplyMovement.objects.filter(supply_id=supply.pk, created_at__gte=entry.created_at)
        .exclude(pk=entry.pk)
        .exists()
        if entry
        else True
    )
    if later:
        raise ValidationError(
            {
                "receipt": "Este insumo teve outras movimentações depois desta compra (baixa, ajuste ou "
                "outra compra), então ela não pode ser cancelada. Corrija pelos ajustes de estoque."
            }
        )
    # tira exatamente o que a compra pôs (no filamento, em gramas)
    saiu = entry.delta
    adjust_supply_stock(
        supply_id=supply.pk,
        delta=-saiu,
        reason=f"Cancelamento de compra de insumo: {receipt.reference or 'entrada de estoque'}",
        actor=actor,
        uncosted=-saiu if receipt.counts_as_expense_snapshot else 0,
    )
    if receipt.paid_at and receipt.total > 0:
        CashEntry.objects.create(
            direction="in",
            amount=receipt.total,
            description=f"Estorno de compra de insumo: {receipt.supply_name}"[:240],
            occurred_on=timezone.localdate(),
            refund_of_supply_receipt=receipt,
            actor=actor,
        )
    supply.refresh_from_db()
    update = []
    # o preço do rolo volta ao de antes só se ainda for o da compra (o dono pode tê-lo editado)
    if receipt.previous_roll_price is not None and supply.roll_price == money(receipt.unit_cost):
        supply.roll_price = receipt.previous_roll_price
        update.append("roll_price")
    # o custo unitário também volta ao de antes, se ainda for o desta compra (spec 040)
    if supply.unit_cost == money(receipt.unit_cost):
        supply.unit_cost = receipt.previous_unit_cost
        update.append("unit_cost")
    if update:
        supply.save(update_fields=[*update, "updated_at"])
    receipt.status = SupplyReceipt.Status.CANCELLED
    receipt.cancelled_at = timezone.now()
    receipt.save(update_fields=["status", "cancelled_at", "updated_at"])
    return receipt


@transaction.atomic
def consume_supplies_for_sale(*, sale, lines, actor):
    """Dá baixa nos insumos usados numa venda, na mesma transação dela (spec 024, etapa 3).

    Saldo insuficiente não impede a venda: o insumo é baixado só até onde tem, e o que foi pedido e o
    que foi baixado ficam gravados em `SaleSupply`, para a tela avisar o que faltou.

    Custo (spec 040): a parte sem custo do saldo sai primeiro, a custo zero; o resto sai pelo custo
    unitário do insumo. O custo fica congelado na linha; quem chama soma e desconta do lucro da venda.
    Filamento não entra (spec 041): ele sai na produção da peça."""
    if not lines:
        return []
    ids = [line["supply_id"] for line in lines]
    if len(set(ids)) != len(ids):
        raise ValidationError({"supplies": "Agrupe o mesmo insumo em uma única linha."})
    supplies = {
        s.id: s
        for s in Supply.objects.select_for_update(of=("self",)).select_related("category").filter(id__in=ids).order_by("id")
    }
    if len(supplies) != len(ids):
        raise ValidationError({"supplies": "Insumo inexistente."})
    if any(s.category.is_filament for s in supplies.values()):
        # filamento é contado em gramas e sai na produção da peça (spec 041), não na venda
        raise ValidationError({"supplies": "Filamento não sai na venda: ele sai do estoque na produção da peça."})
    used = []
    for line in sorted(lines, key=lambda row: str(row["supply_id"])):
        supply = supplies[line["supply_id"]]
        stock, _ = SupplyStock.objects.get_or_create(supply=supply)
        requested = line["quantity"]
        taken = min(requested, stock.quantity)
        zero_cost = min(stock.uncosted, taken)
        if taken > 0:
            adjust_supply_stock(
                supply_id=supply.id, delta=-taken, reason="Venda confirmada", actor=actor, sale=sale,
                uncosted=-zero_cost,
            )
        unit_cost = money(supply.unit_cost or 0)
        used.append(
            SaleSupply.objects.create(
                sale=sale,
                supply=supply,
                supply_name=supply.name,
                requested=requested,
                taken=taken,
                zero_cost_qty=zero_cost,
                unit_cost=unit_cost,
                cost_total=money(unit_cost * (taken - zero_cost)),
            )
        )
    return used


def estimate_supplies_cost(lines):
    """Custo que os insumos da venda teriam agora (spec 048), pela mesma regra de `consume_supplies_for_sale`:
    a parte sem custo do saldo sai primeiro, o resto pelo custo unitário; falta de saldo baixa só o que tem. Não
    baixa nada."""
    ids = [line["supply_id"] for line in lines]
    if len(set(ids)) != len(ids):
        raise ValidationError({"supplies": "Agrupe o mesmo insumo em uma única linha."})
    supplies = {s.id: s for s in Supply.objects.select_related("category", "stock").filter(id__in=ids)}
    if len(supplies) != len(ids):
        raise ValidationError({"supplies": "Insumo inexistente."})
    if any(s.category.is_filament for s in supplies.values()):
        raise ValidationError({"supplies": "Filamento não sai na venda: ele sai do estoque na produção da peça."})
    total = money(0)
    for line in lines:
        supply = supplies[line["supply_id"]]
        stock = getattr(supply, "stock", None)
        quantity, uncosted = (stock.quantity, stock.uncosted) if stock else (0, 0)
        taken = min(line["quantity"], quantity)
        total += money(supply.unit_cost or 0) * (taken - min(uncosted, taken))
    return money(total)


@transaction.atomic
def change_supplies_for_sale(*, sale, lines, actor):
    """Corrige os insumos de uma venda já registrada (spec 042), só pela diferença.

    `lines` é a lista nova completa (`supply_id`, `quantity`); insumo fora dela sai da venda. A comparação é com o
    que **de fato saiu** (`taken`):
    - a menos: volta ao saldo, primeiro as unidades que saíram com custo (o custo da venda cai pela média delas),
      depois as que saíram sem custo, que voltam sem custo;
    - a mais: sai como numa venda nova (parte sem custo primeiro, depois o custo unitário atual); falta de saldo
      não impede, baixa até onde tem.
    O que não mudou fica com o custo congelado. Devolve as linhas que ficaram na venda."""
    ids = [line["supply_id"] for line in lines]
    if len(set(ids)) != len(ids):
        raise ValidationError({"supplies": "Agrupe o mesmo insumo em uma única linha."})
    wanted = {line["supply_id"]: line["quantity"] for line in lines}
    current = {line.supply_id: line for line in SaleSupply.objects.select_for_update().filter(sale=sale)}
    all_ids = sorted(set(wanted) | set(current), key=str)
    supplies = {
        s.id: s
        for s in Supply.objects.select_for_update(of=("self",)).select_related("category").filter(id__in=all_ids).order_by("id")
    }
    if any(i not in supplies for i in wanted):
        raise ValidationError({"supplies": "Insumo inexistente."})
    if any(supplies[i].category.is_filament for i in wanted if i not in current):
        raise ValidationError({"supplies": "Filamento não sai na venda: ele sai do estoque na produção da peça."})
    kept = []
    for supply_id in all_ids:
        supply, line, want = supplies[supply_id], current.get(supply_id), wanted.get(supply_id, 0)
        if line is None:
            line = SaleSupply(
                sale=sale, supply=supply, supply_name=supply.name, requested=want, taken=0, zero_cost_qty=0,
                unit_cost=money(0), cost_total=money(0),
            )
        if want < line.taken:
            back = line.taken - want
            costed = line.taken - line.zero_cost_qty
            back_costed = min(back, costed)
            back_zero = back - back_costed
            # a parte com custo volta pela média do que saiu; tudo de volta devolve o custo exato
            refund = line.cost_total if back_costed == costed else money(line.cost_total * back_costed / costed)
            adjust_supply_stock(
                supply_id=supply.id, delta=back, reason="Correção de venda", actor=actor, sale=sale,
                allow_inactive=True, uncosted=back_zero,
            )
            line.taken -= back
            line.zero_cost_qty -= back_zero
            line.cost_total = money(line.cost_total - refund)
        elif want > line.taken:
            stock, _ = SupplyStock.objects.get_or_create(supply=supply)
            take = min(want - line.taken, stock.quantity)
            zero = min(stock.uncosted, take)
            if take > 0:
                adjust_supply_stock(
                    supply_id=supply.id, delta=-take, reason="Correção de venda", actor=actor, sale=sale,
                    uncosted=-zero,
                )
            line.taken += take
            line.zero_cost_qty += zero
            line.cost_total = money(line.cost_total + money(supply.unit_cost or 0) * (take - zero))
        line.requested = want
        if want == 0:
            if line.pk:
                line.delete()
            continue
        costed = line.taken - line.zero_cost_qty
        line.unit_cost = money(line.cost_total / costed) if costed else money(supply.unit_cost or 0)
        line.save()
        kept.append(line)
    return kept


@transaction.atomic
def restore_supplies_for_sale(*, sale, actor):
    """Devolve ao saldo o que a venda baixou (só `taken`), mesmo que o insumo esteja inativo hoje. O que
    saiu sem custo volta sem custo; o resto volta com custo (spec 040)."""
    for line in SaleSupply.objects.select_for_update().filter(sale=sale, taken__gt=0).order_by("supply_id"):
        adjust_supply_stock(
            supply_id=line.supply_id,
            delta=line.taken,
            reason="Cancelamento de venda",
            actor=actor,
            sale=sale,
            allow_inactive=True,
            uncosted=line.zero_cost_qty,
        )


def production_requirements(product, quantity):
    """O que produzir `quantity` peças deste produto tira dos insumos (spec 041): `[(insumo, quantidade)]`.
    Filamento em gramas (arredondado para cima), componentes em unidades. Produto sem parâmetros 3D, ou
    peça sem linhas de filamento (preço por kg digitado), não tem filamento a baixar."""
    profile = getattr(product, "printing", None)
    if profile is None:
        return []
    needs = {}
    for line in profile.filaments.select_related("filament"):
        grams = int((line.grams * quantity).to_integral_value(rounding=ROUND_CEILING))
        needs[line.filament_id] = (line.filament, grams)
    for line in profile.components.select_related("supply"):
        supply, before = needs.get(line.supply_id, (line.supply, 0))
        needs[line.supply_id] = (supply, before + line.quantity * quantity)
    return [(supply, amount) for supply, amount in needs.values() if amount > 0]


@transaction.atomic
def consume_supplies_for_production(*, production, actor):
    """Dá baixa no filamento e nos componentes de uma produção (spec 041), na mesma transação dela.

    Falta de saldo não impede a produção: baixa até onde tem e grava o pedido e o baixado em
    `ProductionSupply`. Não há custo de venda aqui: o custo desses insumos já está no custo da peça, que é o
    custo da entrada de produção."""
    lines = production_requirements(production.product, production.quantity)
    if not lines:
        return []
    ids = sorted(supply.id for supply, _ in lines)
    locked = {s.id: s for s in Supply.objects.select_for_update().filter(id__in=ids).order_by("id")}
    used = []
    for supply, requested in sorted(lines, key=lambda row: str(row[0].id)):
        supply = locked[supply.id]
        stock, _ = SupplyStock.objects.get_or_create(supply=supply)
        taken = min(requested, stock.quantity)
        zero_cost = min(stock.uncosted, taken)
        if taken > 0:
            adjust_supply_stock(
                supply_id=supply.id,
                delta=-taken,
                reason=f"Produção: {production.quantity} × {production.product_name}"[:240],
                actor=actor,
                production=production,
                uncosted=-zero_cost,
            )
        used.append(
            ProductionSupply.objects.create(
                production=production,
                supply=supply,
                supply_name=supply.name,
                unit=supply.unit,
                requested=requested,
                taken=taken,
                zero_cost_qty=zero_cost,
            )
        )
    return used


@transaction.atomic
def restore_supplies_for_production(*, production, actor):
    """Devolve ao saldo o que a produção baixou (só `taken`), quando ela é cancelada (spec 041)."""
    lines = ProductionSupply.objects.select_for_update().filter(production=production, taken__gt=0)
    for line in lines.order_by("supply_id"):
        adjust_supply_stock(
            supply_id=line.supply_id,
            delta=line.taken,
            reason=f"Cancelamento de produção: {production.product_name}"[:240],
            actor=actor,
            production=production,
            allow_inactive=True,
            uncosted=line.zero_cost_qty,
        )


@transaction.atomic
def set_product_supplies(*, product, lines):
    """Troca a embalagem padrão do produto (spec 040) pelas linhas informadas."""
    ids = [line["supply"].id for line in lines]
    if len(set(ids)) != len(ids):
        raise ValidationError({"default_supplies": "Agrupe o mesmo insumo em uma única linha."})
    ProductSupply.objects.filter(product=product).exclude(supply_id__in=ids).delete()
    for line in lines:
        ProductSupply.objects.update_or_create(
            product=product, supply=line["supply"], defaults={"quantity": line["quantity"]}
        )
