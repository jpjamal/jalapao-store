from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models.functions import Lower

from apps.catalog.models import amount
from apps.common.models import Entity
from apps.supplies.domain.pricing import price_per_gram, price_per_kg


class SupplyCategory(Entity):
    """Categoria de insumo (spec 024), separada das categorias de produto.
    `is_filament` diz que os insumos dela são filamento, com material, cor e dados do rolo."""

    name = models.CharField(max_length=100)
    is_filament = models.BooleanField(default=False)
    # a compra paga de insumos desta categoria entra como despesa no Resultado do negócio (spec 026).
    # Fica desligado onde o custo já está no custo da peça (filamento, acabamento, colas e fitas).
    counts_as_expense = models.BooleanField(default=True)
    # fita, cola e o que não se mede por pedaço (spec 062): a unidade é usada até acabar e o dono marca "Acabou"
    used_until_empty = models.BooleanField(default=False)
    active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name", "id"]
        verbose_name_plural = "supply categories"
        constraints = [models.UniqueConstraint(Lower("name"), name="supply_category_name_unique_ci")]

    def __str__(self):
        return self.name


class Supply(Entity):
    """Insumo: o que a loja consome para fabricar, embalar, enviar ou operar. Não é produto:
    não tem SKU nem preço de venda e nunca aparece em vendas ou anúncios."""

    category = models.ForeignKey(SupplyCategory, on_delete=models.PROTECT, related_name="supplies")
    name = models.CharField(max_length=120)
    unit = models.CharField(max_length=30, default="unidade")
    notes = models.CharField(max_length=500, blank=True)
    active = models.BooleanField(default=True)
    # só para categoria de filamento
    material = models.CharField(max_length=40, blank=True)
    color = models.CharField(max_length=40, blank=True)
    roll_weight_g = models.DecimalField(
        max_digits=10, decimal_places=3, null=True, blank=True, validators=[MinValueValidator(Decimal("0.001"))]
    )
    roll_price = models.DecimalField(
        max_digits=14, decimal_places=2, null=True, blank=True, validators=[MinValueValidator(0)]
    )
    # custo de cada unidade que sai numa venda (spec 040): o da última compra ou do último ajuste de
    # entrada com custo. Muda só por esses caminhos, nunca editado à mão.
    unit_cost = models.DecimalField(
        max_digits=14, decimal_places=2, null=True, blank=True, validators=[MinValueValidator(0)]
    )

    class Meta:
        ordering = ["name", "id"]
        verbose_name_plural = "supplies"
        constraints = [
            models.UniqueConstraint(Lower("name"), "category", name="supply_name_unique_ci_per_category")
        ]

    def __str__(self):
        return self.name

    @property
    def price_per_gram(self):
        if self.roll_price is None or not self.roll_weight_g:
            return None
        return price_per_gram(self.roll_price, self.roll_weight_g)

    @property
    def price_per_kg(self):
        if self.roll_price is None or not self.roll_weight_g:
            return None
        return price_per_kg(self.roll_price, self.roll_weight_g)


class SupplyStock(models.Model):
    """Saldo de um insumo: só quantidade inteira, sem custo médio. Filamento é contado em **gramas** desde a
    spec 041 (a compra continua em rolos e entra como rolos × peso do rolo); os demais, na unidade do insumo.

    `uncosted` (spec 040) é a parte do saldo que sai **sem custo** numa venda: unidades de compras que já
    entraram como despesa no Resultado do negócio, entradas por ajuste sem custo e o saldo que existia
    antes da spec 040. Toda saída consome essa parte primeiro."""

    supply = models.OneToOneField(Supply, primary_key=True, on_delete=models.PROTECT, related_name="stock")
    quantity = models.PositiveIntegerField(default=0)
    uncosted = models.PositiveIntegerField(default=0)
    version = models.PositiveBigIntegerField(default=0)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=models.Q(uncosted__lte=models.F("quantity")), name="supply_stock_uncosted_le_quantity"
            )
        ]


class SupplyReceipt(Entity):
    """Compra de insumo (spec 024). Cancelar não apaga: a compra fica marcada como cancelada."""

    class Status(models.TextChoices):
        CONFIRMED = "confirmed", "Confirmada"
        CANCELLED = "cancelled", "Cancelada"

    supply = models.ForeignKey(Supply, on_delete=models.PROTECT, related_name="receipts")
    supply_name = models.CharField(max_length=120)
    quantity = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    unit_cost = amount()
    total = amount()
    # Congela a regra vigente quando a compra é criada. Trocar a categoria do insumo ou mudar a
    # opção da categoria depois não pode reclassificar uma compra histórica no Resultado do negócio.
    counts_as_expense_snapshot = models.BooleanField()
    occurred_on = models.DateField()
    supplier = models.CharField(max_length=200, blank=True)
    reference = models.CharField(max_length=100, blank=True)
    notes = models.CharField(max_length=500, blank=True)
    idempotency_key = models.UUIDField(unique=True)
    request_hash = models.CharField(max_length=64)
    paid_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.CONFIRMED)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    # preço do rolo antes da compra, para voltar a ele ao cancelar (só filamento)
    previous_roll_price = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    # custo unitário do insumo antes da compra, para voltar a ele ao cancelar (spec 040)
    previous_unit_cost = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.CheckConstraint(condition=models.Q(quantity__gt=0), name="supply_receipt_quantity_positive"),
            models.CheckConstraint(
                condition=models.Q(unit_cost__gte=0, total__gte=0), name="supply_receipt_cost_nonnegative"
            ),
        ]


class SupplyMovement(Entity):
    """Razão imutável do saldo de um insumo: toda compra, baixa, ajuste e cancelamento."""

    supply = models.ForeignKey(Supply, on_delete=models.PROTECT, related_name="movements")
    delta = models.IntegerField()
    balance_after = models.PositiveIntegerField()
    reason = models.CharField(max_length=240)
    # custo unitário informado num ajuste de entrada (spec 040); vazio nos demais movimentos
    unit_cost = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    # uma unidade usada até o fim (spec 062): é o que conta na duração média do insumo
    finished = models.BooleanField(default=False)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    # a movimentação de entrada da compra (as de cancelamento e ajuste não têm)
    receipt = models.OneToOneField(
        SupplyReceipt, null=True, blank=True, on_delete=models.PROTECT, related_name="movement"
    )
    # a venda que usou o insumo (spec 024, etapa 3)
    sale = models.ForeignKey(
        "sales.Sale", null=True, blank=True, on_delete=models.PROTECT, related_name="supply_movements"
    )
    # a produção que consumiu o insumo, ou o cancelamento dela (spec 041)
    production = models.ForeignKey(
        "inventory.Receipt", null=True, blank=True, on_delete=models.PROTECT, related_name="supply_movements"
    )

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [models.CheckConstraint(condition=~models.Q(delta=0), name="supply_movement_nonzero")]


class SaleSupply(Entity):
    """Insumo usado numa venda (spec 024, etapa 3): o que o dono pediu e o que de fato foi baixado.
    Falta de saldo não impede a venda: `taken` pode ser menor que `requested`. Cancelar a venda
    devolve exatamente `taken`."""

    sale = models.ForeignKey("sales.Sale", on_delete=models.PROTECT, related_name="supply_lines")
    supply = models.ForeignKey(Supply, on_delete=models.PROTECT, related_name="sale_lines")
    supply_name = models.CharField(max_length=120)
    requested = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    taken = models.PositiveIntegerField()
    # custo na venda (spec 040), congelado: das unidades baixadas, `zero_cost_qty` saíram sem custo
    # (já contadas como despesa ou sem custo conhecido); as outras custaram `unit_cost` cada.
    zero_cost_qty = models.PositiveIntegerField(default=0)
    unit_cost = amount()
    cost_total = amount()

    class Meta:
        ordering = ["supply_name", "id"]
        constraints = [
            models.UniqueConstraint(fields=["sale", "supply"], name="sale_supply_unique"),
            models.CheckConstraint(condition=models.Q(requested__gt=0), name="sale_supply_requested_positive"),
            models.CheckConstraint(condition=models.Q(taken__lte=models.F("requested")), name="sale_supply_taken_le_requested"),
        ]


class ProductionSupply(Entity):
    """Insumo consumido numa produção (spec 041): o filamento (em gramas) e os componentes da peça 3D,
    multiplicados pela quantidade produzida. Como na venda, falta de saldo não impede a produção: `taken`
    pode ser menor que `requested`. Cancelar a produção devolve exatamente `taken`, e a parte que saiu sem
    custo (`zero_cost_qty`) volta sem custo."""

    production = models.ForeignKey("inventory.Receipt", on_delete=models.PROTECT, related_name="supply_lines")
    supply = models.ForeignKey(Supply, on_delete=models.PROTECT, related_name="production_lines")
    supply_name = models.CharField(max_length=120)
    unit = models.CharField(max_length=30)
    requested = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    taken = models.PositiveIntegerField()
    zero_cost_qty = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["supply_name", "id"]
        constraints = [
            models.UniqueConstraint(fields=["production", "supply"], name="production_supply_unique"),
            models.CheckConstraint(condition=models.Q(requested__gt=0), name="production_supply_requested_positive"),
            models.CheckConstraint(
                condition=models.Q(taken__lte=models.F("requested")), name="production_supply_taken_le_requested"
            ),
        ]


class ProductSupply(Entity):
    """Embalagem padrão do produto (spec 040): insumos sugeridos na venda, por unidade vendida."""

    product = models.ForeignKey("catalog.Product", on_delete=models.CASCADE, related_name="default_supplies")
    supply = models.ForeignKey(Supply, on_delete=models.PROTECT, related_name="product_defaults")
    quantity = models.PositiveIntegerField(validators=[MinValueValidator(1)])

    class Meta:
        ordering = ["supply__name", "id"]
        constraints = [
            models.UniqueConstraint(fields=["product", "supply"], name="product_supply_unique"),
            models.CheckConstraint(condition=models.Q(quantity__gt=0), name="product_supply_quantity_positive"),
        ]
