from django.conf import settings
from django.db import models
from apps.common.models import Entity
from apps.catalog.models import amount
from decimal import Decimal
from django.core.validators import MinValueValidator


class Stock(models.Model):
    product = models.OneToOneField(
        "catalog.Product", primary_key=True, on_delete=models.PROTECT, related_name="stock"
    )
    quantity = models.PositiveIntegerField(default=0)
    version = models.PositiveBigIntegerField(default=0)
    value = amount()

    @property
    def average_cost(self):
        return (self.value / self.quantity).quantize(Decimal("0.000001")) if self.quantity else Decimal(0)

    class Meta:
        constraints = [
            models.CheckConstraint(condition=models.Q(value__gte=0), name="stock_value_nonnegative"),
            models.CheckConstraint(
                condition=models.Q(quantity__gt=0) | models.Q(value=0), name="empty_stock_zero_value"
            ),
        ]


class Receipt(Entity):
    class Kind(models.TextChoices):
        PURCHASE = "purchase", "Compra"
        PRODUCTION = "production", "Produção"

    class Status(models.TextChoices):
        CONFIRMED = "confirmed", "Confirmada"
        CANCELLED = "cancelled", "Cancelada"

    product = models.ForeignKey("catalog.Product", on_delete=models.PROTECT, related_name="receipts")
    product_name = models.CharField(max_length=200)
    kind = models.CharField(max_length=12, choices=Kind.choices)
    quantity = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    unit_cost = amount()
    total = amount()
    occurred_on = models.DateField()
    supplier = models.CharField(max_length=200, blank=True)
    reference = models.CharField(max_length=100, blank=True)
    notes = models.CharField(max_length=500, blank=True)
    idempotency_key = models.UUIDField(unique=True)
    request_hash = models.CharField(max_length=64)
    paid_at = models.DateTimeField(null=True, blank=True)
    # cancelar não apaga: a entrada fica no histórico marcada como cancelada (spec 023)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.CONFIRMED)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.CheckConstraint(condition=models.Q(quantity__gt=0), name="receipt_quantity_positive"),
            models.CheckConstraint(
                condition=models.Q(unit_cost__gte=0, total__gte=0), name="receipt_cost_nonnegative"
            ),
        ]


class Movement(Entity):
    product = models.ForeignKey("catalog.Product", on_delete=models.PROTECT, related_name="movements")
    delta = models.IntegerField()
    balance_after = models.PositiveIntegerField()
    reason = models.CharField(max_length=240)
    sale = models.ForeignKey("sales.Sale", null=True, blank=True, on_delete=models.PROTECT)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    receipt = models.OneToOneField(
        Receipt, null=True, blank=True, on_delete=models.PROTECT, related_name="movement"
    )
    value_delta = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    value_after = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [models.CheckConstraint(condition=~models.Q(delta=0), name="movement_nonzero")]


class SerialUnit(Entity):
    """Uma unidade com número de série (specs 075 e 076). A situação é a de agora; o histórico fica em `SerialEvent`."""

    class Source(models.TextChoices):
        MANUFACTURER = "manufacturer", "Do fabricante"
        GENERATED = "generated", "Gerado pela loja"

    class Status(models.TextChoices):
        AVAILABLE = "available", "Na loja"
        SOLD = "sold", "Vendida"
        RETURNED = "returned", "Devolvida"
        VOID = "void", "Entrada cancelada"

    product = models.ForeignKey("catalog.Product", on_delete=models.PROTECT, related_name="serial_units")
    serial = models.CharField(max_length=64, db_index=True)
    source = models.CharField(max_length=12, choices=Source.choices)
    status = models.CharField(max_length=10, choices=Status.choices)
    # produção que gerou o número (spec 076)
    receipt = models.ForeignKey(Receipt, null=True, blank=True, on_delete=models.PROTECT, related_name="serial_units")

    class Meta:
        ordering = ["-created_at", "serial"]
        constraints = [models.UniqueConstraint(fields=["product", "serial"], name="serial_unit_product_serial_unique")]


class SaleSerial(Entity):
    """Unidade que saiu num pedido. Desfazer a leitura marca `removed_at`; a devolução marca `returned_at`. Nada é
    apagado (spec 075)."""

    sale = models.ForeignKey("sales.Sale", on_delete=models.PROTECT, related_name="serials")
    product = models.ForeignKey("catalog.Product", on_delete=models.PROTECT, related_name="+")
    unit = models.ForeignKey(SerialUnit, on_delete=models.PROTECT, related_name="sales")
    removed_at = models.DateTimeField(null=True, blank=True)
    returned_at = models.DateTimeField(null=True, blank=True)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)

    class Meta:
        ordering = ["created_at", "id"]


class SerialEvent(models.Model):
    """Histórico de uma unidade, só acrescentado. `id` crescente dá a ordem mesmo com dois eventos no mesmo instante."""

    class Kind(models.TextChoices):
        ENTRY = "entry", "Entrada"
        SALE = "sale", "Venda"
        UNLINKED = "unlinked", "Leitura desfeita"
        RETURN = "return", "Devolução"
        VOID = "void", "Entrada cancelada"

    id = models.BigAutoField(primary_key=True)
    unit = models.ForeignKey(SerialUnit, on_delete=models.PROTECT, related_name="events")
    kind = models.CharField(max_length=10, choices=Kind.choices)
    created_at = models.DateTimeField(auto_now_add=True)
    sale = models.ForeignKey("sales.Sale", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    receipt = models.ForeignKey(Receipt, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    notes = models.CharField(max_length=300, blank=True)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)

    class Meta:
        ordering = ["id"]
