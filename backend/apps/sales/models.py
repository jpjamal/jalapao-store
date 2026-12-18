from django.conf import settings
from django.db import models
from django.utils import timezone
from apps.common.models import Entity
from apps.catalog.models import amount


class Sale(Entity):
    class Channel(models.TextChoices):
        DIRECT = "direct", "Boca a boca"
        SITE = "site", "Site Jalapão"
        ML = "mercado_livre", "Mercado Livre"
        SHOPEE = "shopee", "Shopee"
        OTHER = "other", "Outro"

    # nestes canais a venda sempre tem o número do pedido (spec 063)
    MARKETPLACES = (Channel.ML, Channel.SHOPEE)

    channel = models.CharField(max_length=20, choices=Channel.choices)
    # dia em que a venda aconteceu (spec 042): começa no dia do registro e pode ser corrigido; não mexe no caixa
    sold_on = models.DateField(default=timezone.localdate, db_index=True)
    reference = models.CharField(max_length=100, blank=True)
    # código do pedido no marketplace, quando a venda foi importada de lá (spec 015)
    external_id = models.CharField(max_length=40, blank=True)
    external_channel = models.CharField(max_length=20, blank=True)
    deleted_at = models.DateTimeField(null=True, blank=True)
    idempotency_key = models.UUIDField(unique=True)
    request_hash = models.CharField(max_length=64)
    gross = amount()
    discount = amount()
    platform_fee = amount()
    shipping_cost = amount()
    # recarga automática de Ads que o marketplace tirou deste pedido (spec 063): não entrou no caixa, virou crédito
    ads_withheld = amount()
    cost_total = amount()
    # custo dos insumos usados (embalagem, etiqueta…), congelado na venda e descontado do lucro (spec 040)
    supplies_cost = amount()
    net = models.DecimalField(max_digits=14, decimal_places=2)
    profit = models.DecimalField(max_digits=14, decimal_places=2)
    status = models.CharField(
        max_length=12, default="confirmed", choices=[("confirmed", "Confirmada"), ("cancelled", "Cancelada")]
    )
    received_at = models.DateTimeField(null=True, blank=True)
    # dia em que o dinheiro entrou (spec 067); `received_at` é quando isso foi registrado
    received_on = models.DateField(null=True, blank=True, db_index=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)

    class Meta:
        # mais recente primeiro pela data da venda (spec 042); no mesmo dia, pela ordem do registro
        ordering = ["-sold_on", "-created_at", "-id"]
        constraints = [
            # um pedido do marketplace vira no máximo uma venda
            models.UniqueConstraint(
                fields=["external_channel", "external_id"],
                condition=~models.Q(external_id=""),
                name="sale_external_order_unique",
            )
        ]


class SaleLabel(Entity):
    """ZPL original kept with the sale so the shipping label can be regenerated."""

    sale = models.OneToOneField(Sale, on_delete=models.PROTECT, related_name="label")
    zpl = models.TextField()
    source_name = models.CharField(max_length=255, blank=True)
    order_id = models.CharField(max_length=100, blank=True)
    recipient_name = models.CharField(max_length=200, blank=True)
    recipient_city = models.CharField(max_length=120, blank=True)
    recipient_state = models.CharField(max_length=60, blank=True)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)


class SaleRevision(Entity):
    sale = models.ForeignKey(Sale, on_delete=models.PROTECT, related_name="revisions")
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    action = models.CharField(max_length=10, choices=[("edit", "Edição"), ("delete", "Exclusão")])
    before = models.JSONField()
    after = models.JSONField()
    request_key = models.UUIDField(null=True, blank=True)
    request_hash = models.CharField(max_length=64, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [models.UniqueConstraint(fields=["sale", "request_key"], name="sale_revision_request_unique")]


class SaleItem(Entity):
    sale = models.ForeignKey(Sale, on_delete=models.PROTECT, related_name="items")
    product = models.ForeignKey("catalog.Product", on_delete=models.PROTECT)
    product_name = models.CharField(max_length=200)
    quantity = models.PositiveIntegerField()
    unit_price = amount()
    unit_cost = amount()
    cost_total = amount()
    # unidades marcadas "sem número de série" na saída (spec 075)
    serials_skipped = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [
            models.CheckConstraint(condition=models.Q(quantity__gt=0), name="sale_quantity_positive"),
            models.UniqueConstraint(fields=["sale", "product"], name="sale_product_unique"),
        ]


class SaleItemPart(Entity):
    """O que saiu do estoque por um item de kit (spec 069): cada peça, quantas e a que custo. Cancelar ou corrigir a
    venda devolve exatamente isto, mesmo que a lista do kit mude depois."""

    item = models.ForeignKey(SaleItem, on_delete=models.CASCADE, related_name="parts")
    product = models.ForeignKey("catalog.Product", on_delete=models.PROTECT, related_name="+")
    product_name = models.CharField(max_length=200)
    quantity = models.PositiveIntegerField()
    cost_total = amount()

    class Meta:
        ordering = ["product_id"]
        constraints = [
            models.CheckConstraint(condition=models.Q(quantity__gt=0), name="sale_item_part_quantity_positive"),
            models.UniqueConstraint(fields=["item", "product"], name="sale_item_part_unique"),
        ]
