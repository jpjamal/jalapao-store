"""Anúncio e variação → produto da loja (spec 063).

A planilha de pedidos não traz o código do anúncio: o item é achado pelo título. O produto vem das vendas que o dono já
cadastrou com o número do pedido ou do SKU da loja escrito no anúncio (spec 064); o que sobra, a tela pergunta."""

from collections import defaultdict
from difflib import SequenceMatcher

from django.core.exceptions import ValidationError
from django.db import transaction

from apps.catalog.models import Product
from apps.marketplaces.domain import sku
from apps.marketplaces.domain.text import plain, title_key
from apps.marketplaces.models import ListingProduct, ListingTitle, MarketplaceOrderLine, ShopListing


def listing_for(*, channel, title, item_id=""):
    """O anúncio pelo código (relatório de Ads) ou pelo título (pedido); cria se for novo. Anúncio que nasceu do
    pedido ganha o código quando aparece no relatório com o mesmo título."""
    key = title_key(title)
    known = ListingTitle.objects.select_related("listing").filter(channel=channel, key=key).first()
    listing = known.listing if known else None
    if item_id and (listing is None or listing.item_id != item_id):
        by_code = ShopListing.objects.filter(channel=channel, item_id=item_id).first()
        if by_code is not None and listing is not None and not listing.item_id:
            # o mesmo anúncio com outro título: os pedidos do título novo passam para ele
            _merge(listing, into=by_code)
            return by_code
        if by_code is None and listing is not None and not listing.item_id:
            listing.item_id = item_id
            listing.save(update_fields=["item_id", "updated_at"])
            return listing
        listing = by_code
    if listing is None:
        listing = ShopListing.objects.create(channel=channel, item_id=item_id, title=title[:300])
    if known is None:
        ListingTitle.objects.create(listing=listing, channel=channel, key=key)
    return listing


def _merge(old, *, into):
    taken = set(into.products.values_list("variation_key", flat=True))
    old.products.exclude(variation_key__in=taken).update(listing=into)
    old.titles.update(listing=into)
    old.order_lines.update(listing=into)
    old.ads.update(listing=into)
    old.delete()


def line_key(line):
    return line.listing_id, plain(line.variation)[:150]


def product_map(channel) -> dict:
    """(anúncio, variação) → vínculo, com o produto já carregado."""
    links = ListingProduct.objects.select_related("product").filter(listing__channel=channel)
    return {(link.listing_id, link.variation_key): link for link in links}


@transaction.atomic
def set_link(*, listing, variation, product, units):
    if not product.active:
        raise ValidationError({"product": "Produto inativo não recebe vínculo."})
    link, _ = ListingProduct.objects.update_or_create(
        listing=listing, variation_key=plain(variation)[:150],
        defaults={"variation": variation[:150], "product": product, "units": units},
    )
    return link


def _deduce(lines, items, links):
    """(linha, produto, unidades) da única linha sem produto, quando sobra um único item da venda para ela."""
    items, unknown = dict(items), []
    for line in lines:
        link = links.get(line_key(line))
        if link is None:
            unknown.append(line)
        elif items.get(link.product_id) == line.quantity * link.units:
            items.pop(link.product_id)
        else:
            return None
    if len(unknown) != 1 or len(items) != 1:
        return None
    (product_id, quantity), line = items.popitem(), unknown[0]
    return None if quantity % line.quantity else (line, product_id, quantity // line.quantity)


@transaction.atomic
def learn(channel, pairs):
    """Aprende com as vendas já cadastradas. `pairs`: [(pedido, venda)]. Só grava o que todas as vendas confirmam: se
    duas discordam, ou se a conta não fecha, fica para o dono responder. Devolve quantos vínculos aprendeu."""
    learned = 0
    # a segunda volta usa o que a primeira aprendeu (pedido com dois itens, um deles novo)
    for _ in range(2):
        links, votes, samples = product_map(channel), defaultdict(set), {}
        for order, sale in pairs:
            found = _deduce(order.lines.all(), {i.product_id: i.quantity for i in sale.items.all()}, links)
            if found:
                line, product_id, units = found
                votes[line_key(line)].add((product_id, units))
                samples[line_key(line)] = line
        agreed = {key: next(iter(options)) for key, options in votes.items() if len(options) == 1}
        ListingProduct.objects.bulk_create([
            ListingProduct(
                listing_id=key[0], variation=samples[key].variation, variation_key=key[1], product_id=product_id,
                units=units,
            )
            for key, (product_id, units) in agreed.items()
        ])
        learned += len(agreed)
        if not agreed:
            break
    return learned


def _by_sku() -> dict:
    return {sku.normal(product.sku): product for product in Product.objects.all()}


def _latest_lines(channel) -> dict:
    """(anúncio, variação) → item do pedido mais recente: é o SKU dele que está na Shopee."""
    lines = MarketplaceOrderLine.objects.filter(order__channel=channel).order_by("order__ordered_at", "order_id", "position")
    return {line_key(line): line for line in lines}


def _product_of(code, title, variation, products):
    """(produto ativo do SKU, unidades). Unidades None: parece kit e o SKU não diz quantas, então o dono responde."""
    found = sku.read(code, products)
    product = products[found[0]] if found else None
    if product is None or not product.active:
        return None
    if found[1] is None and sku.looks_like_kit(title, variation, product.name):
        return product, None
    return product, found[1] or 1


@transaction.atomic
def learn_from_sku(channel) -> int:
    """Liga pelo SKU da loja o que ainda não tem produto. Nunca troca vínculo que existe."""
    links, products, created = product_map(channel), _by_sku(), []
    for key, line in _latest_lines(channel).items():
        found = None if key in links else _product_of(line.sku, line.title, line.variation, products)
        if found and found[1]:
            created.append(ListingProduct(
                listing_id=key[0], variation=line.variation, variation_key=key[1], product=found[0], units=found[1],
            ))
    ListingProduct.objects.bulk_create(created)
    return len(created)


def _sku_status(link, line, products) -> str:
    """Como está na Shopee o SKU de um anúncio já ligado."""
    if line is None:
        return "no_orders"
    if not line.sku:
        return "missing"
    found = sku.read(line.sku, products)
    if found is None:
        return "different"
    if products[found[0]].pk != link.product_id:
        return "other_product"
    return "ok" if (found[1] or 1) == link.units else "different"


def _suggest(title, variation, products):
    """Produto ativo de nome mais parecido, só para pré-preencher a pergunta; nunca vira vínculo sozinho."""
    wanted = set(plain(f"{title} {variation}").replace("-", " ").split())

    def score(name):
        words = set(name.replace("-", " ").split())
        return len(wanted & words) / max(len(words), 1) + SequenceMatcher(None, name, plain(title)).ratio() / 4

    best = max(((score(plain(p.name)), p) for p in products), key=lambda pair: pair[0], default=None)
    return best[1].pk if best and best[0] >= 0.6 else None


def overview(channel):
    """Vínculos para a tela: primeiro os que faltam (de pedido importado ou de anúncio com gasto), depois os
    definidos."""
    links, missing, by_sku, latest = product_map(channel), {}, _by_sku(), _latest_lines(channel)
    products = sorted((product for product in by_sku.values() if product.active), key=lambda product: product.name)
    lines = MarketplaceOrderLine.objects.select_related("listing").filter(
        order__channel=channel, order__checked_net__isnull=True
    ).exclude(order__status__in=["cancelled", "returned", "unpaid"])
    for line in lines.order_by("title", "variation"):
        if line_key(line) not in links:
            row = missing.setdefault(line_key(line), {"listing": line.listing, "variation": line.variation, "orders": 0})
            row["orders"] += 1
    seen = {listing_id for listing_id, _ in links} | {listing_id for listing_id, _ in missing}
    spending = ShopListing.objects.filter(
        channel=channel, ads__report__replaced_by__isnull=True, ads__spend__gt=0
    ).exclude(pk__in=seen)
    for listing in spending.distinct():
        missing[(listing.pk, "")] = {"listing": listing, "variation": "", "orders": 0}
    rows = []
    for key, row in sorted(missing.items(), key=lambda kv: (-kv[1]["orders"], kv[1]["listing"].title, kv[1]["variation"])):
        listing, variation, line = row["listing"], row["variation"], latest.get(key)
        found = line and _product_of(line.sku, line.title, variation, by_sku)
        suggestion = found[0].pk if found else _suggest(listing.title, variation, products)
        rows.append({
            "listing_id": listing.pk, "title": listing.title, "item_id": listing.item_id, "variation": variation,
            "orders": row["orders"], "units": 1, "product_id": None, "product_name": "", "suggestion_id": suggestion,
            "suggested_by": "sku" if found else "name" if suggestion else "", "shop_sku": "",
            "channel_sku": line.sku if line else "", "sku_status": "",
        })
    known = ListingProduct.objects.select_related("listing", "product").filter(listing__channel=channel)
    for link in known.order_by("listing__title", "variation"):
        line = latest.get((link.listing_id, link.variation_key))
        rows.append({
            "listing_id": link.listing_id, "title": link.listing.title, "item_id": link.listing.item_id,
            "variation": link.variation, "orders": 0, "units": link.units, "product_id": link.product_id,
            "product_name": link.product.name, "suggestion_id": None, "suggested_by": "",
            "shop_sku": sku.code_for(link.product.sku, link.units), "channel_sku": line.sku if line else "",
            "sku_status": _sku_status(link, line, by_sku),
        })
    return rows
