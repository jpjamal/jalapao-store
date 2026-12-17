"""O que o marketplace informa à loja (spec 063): pedidos, anúncios e gasto com Ads. A venda contábil continua em
`sales.Sale`; o pedido daqui aponta para ela. Nenhum dado do comprador é guardado."""

from django.conf import settings
from django.db import models

from apps.catalog.models import amount
from apps.common.models import Entity
from apps.marketplaces.domain import orders as status
from apps.marketplaces.domain.records import AUTOMATIC, DETAILED, FREE, GENERAL, RECHARGE

CHANNELS = [("shopee", "Shopee"), ("mercado_livre", "Mercado Livre")]


class ChannelSettings(Entity):
    """Regras da loja para um marketplace."""

    channel = models.CharField(max_length=20, choices=CHANNELS, unique=True)
    # data da primeira venda do canal cadastrada; fixada na primeira importação
    counting_from = models.DateField(null=True, blank=True)
    # recarga automática de Ads tirada de cada pedido novo
    ads_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    # categoria das recargas no Caixa: escolhida, o gasto importado passa a ser a despesa no lugar delas
    ads_category = models.OneToOneField(
        "finance.CashCategory", null=True, blank=True, on_delete=models.PROTECT, related_name="ads_settings"
    )
    # a categoria contava no Resultado antes da escolha? Ao tirar a escolha, volta a ser assim
    ads_category_counted = models.BooleanField(default=True)
    # código da loja nos relatórios: evita misturar o relatório de outra loja
    shop_id = models.CharField(max_length=30, blank=True)

    class Meta:
        verbose_name_plural = "channel settings"


class ImportBatch(Entity):
    """Um arquivo enviado. Guarda o resumo e o hash, nunca o arquivo."""

    class Kind(models.TextChoices):
        ORDERS = "orders", "Pedidos"
        GENERAL = GENERAL, "Ads: dados gerais"
        DETAILED = DETAILED, "Ads: GMV Max da Loja"
        STATEMENT = "statement", "Ads: extrato"
        BALANCE = "balance", "Balanço"

    channel = models.CharField(max_length=20, choices=CHANNELS)
    kind = models.CharField(max_length=10, choices=Kind.choices)
    file_name = models.CharField(max_length=200)
    sha256 = models.CharField(max_length=64)
    summary = models.JSONField(default=dict)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)

    class Meta:
        ordering = ["-created_at", "-id"]
        verbose_name_plural = "import batches"


class ShopListing(Entity):
    """Anúncio no marketplace. O código vem dos relatórios de Ads; a planilha de pedidos só traz o título."""

    channel = models.CharField(max_length=20, choices=CHANNELS)
    item_id = models.CharField(max_length=30, blank=True)
    title = models.CharField(max_length=300)

    class Meta:
        ordering = ["title", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["channel", "item_id"], condition=~models.Q(item_id=""), name="shop_listing_item_unique"
            )
        ]

    def __str__(self):
        return self.title


class ListingTitle(Entity):
    """Título que o anúncio tem ou já teve: é por ele que o item do pedido encontra o anúncio."""

    listing = models.ForeignKey(ShopListing, on_delete=models.CASCADE, related_name="titles")
    channel = models.CharField(max_length=20, choices=CHANNELS)
    key = models.CharField(max_length=300)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["channel", "key"], name="listing_title_unique")]


class ListingProduct(Entity):
    """Produto que sai do estoque quando a variação do anúncio é vendida, e quantas unidades dele."""

    listing = models.ForeignKey(ShopListing, on_delete=models.CASCADE, related_name="products")
    variation = models.CharField(max_length=150, blank=True)
    variation_key = models.CharField(max_length=150, blank=True)
    product = models.ForeignKey("catalog.Product", on_delete=models.PROTECT, related_name="marketplace_links")
    units = models.PositiveIntegerField(default=1)

    class Meta:
        ordering = ["variation", "id"]
        constraints = [
            models.UniqueConstraint(fields=["listing", "variation_key"], name="listing_variation_unique"),
            models.CheckConstraint(condition=models.Q(units__gt=0), name="listing_product_units_positive"),
        ]


class MarketplaceOrder(Entity):
    channel = models.CharField(max_length=20, choices=CHANNELS)
    order_id = models.CharField(max_length=40)
    sale = models.OneToOneField(
        "sales.Sale", null=True, blank=True, on_delete=models.PROTECT, related_name="marketplace_order"
    )
    # líquido do pedido que o dono já conferiu com a venda; vazio é "ainda não conferido"
    checked_net = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    # o que o dono escolheu nessa conferência: repetir a mesma escolha não refaz nada
    checked_action = models.CharField(max_length=10, blank=True)
    status = models.CharField(max_length=12, choices=status.STATUSES)
    status_label = models.CharField(max_length=120, blank=True)
    cancel_reason = models.CharField(max_length=200, blank=True)
    return_label = models.CharField(max_length=120, blank=True)
    ordered_at = models.DateTimeField(db_index=True)
    paid_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    gross = amount()
    seller_discount = amount()
    commission = amount()
    service_fee = amount()
    transaction_fee = amount()
    easy_return_fee = amount()
    return_shipping = amount()
    net = models.DecimalField(max_digits=14, decimal_places=2)
    # informativos, não mudam o líquido
    commission_net = amount()
    service_fee_net = amount()
    marketplace_discount = amount()
    buyer_shipping = amount()
    buyer_total = amount()
    batch = models.ForeignKey(ImportBatch, on_delete=models.PROTECT, related_name="orders")

    class Meta:
        ordering = ["-ordered_at", "-id"]
        constraints = [models.UniqueConstraint(fields=["channel", "order_id"], name="marketplace_order_unique")]

    @property
    def fees(self):
        return self.commission + self.service_fee + self.transaction_fee + self.easy_return_fee


class OrderPayment(Entity):
    """Linha do balanço de um pedido (spec 067): quando e quanto o marketplace pagou. Negativo é desconto posterior."""

    channel = models.CharField(max_length=20, choices=CHANNELS)
    order_id = models.CharField(max_length=40)
    moment = models.DateTimeField()
    kind = models.CharField(max_length=80)
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    batch = models.ForeignKey(ImportBatch, on_delete=models.PROTECT, related_name="payments")

    class Meta:
        ordering = ["moment", "order_id"]
        constraints = [
            models.UniqueConstraint(
                fields=["channel", "order_id", "moment", "kind", "amount"], name="order_payment_unique"
            )
        ]


class MarketplaceOrderLine(Entity):
    order = models.ForeignKey(MarketplaceOrder, on_delete=models.CASCADE, related_name="lines")
    listing = models.ForeignKey(ShopListing, on_delete=models.PROTECT, related_name="order_lines")
    position = models.PositiveSmallIntegerField()
    title = models.CharField(max_length=300)
    variation = models.CharField(max_length=150, blank=True)
    sku = models.CharField(max_length=100, blank=True)
    unit_price = amount()
    quantity = models.PositiveIntegerField()
    returned_quantity = models.PositiveIntegerField(default=0)
    subtotal = amount()

    class Meta:
        ordering = ["position"]
        constraints = [models.UniqueConstraint(fields=["order", "position"], name="marketplace_order_line_unique")]


class AdsReport(Entity):
    """Relatório de Ads importado. O substituído por um mais novo fica guardado, fora das contas."""

    channel = models.CharField(max_length=20, choices=CHANNELS)
    kind = models.CharField(max_length=10, choices=[(GENERAL, "Dados gerais"), (DETAILED, "GMV Max da Loja")])
    start = models.DateField()
    end = models.DateField()
    generated_at = models.DateTimeField()
    batch = models.OneToOneField(ImportBatch, on_delete=models.PROTECT, related_name="ads_report")
    replaced_by = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.PROTECT, related_name="replaces"
    )

    class Meta:
        ordering = ["-start", "kind", "-generated_at"]
        constraints = [
            models.CheckConstraint(condition=models.Q(end__gte=models.F("start")), name="ads_report_period_valid")
        ]


class AdsSpend(Entity):
    """Gasto de um anúncio no relatório. Sem anúncio, é a linha da campanha da loja (`campaign`) ou outra linha que a
    Shopee não liga a um anúncio."""

    report = models.ForeignKey(AdsReport, on_delete=models.CASCADE, related_name="lines")
    listing = models.ForeignKey(ShopListing, null=True, blank=True, on_delete=models.PROTECT, related_name="ads")
    campaign = models.BooleanField(default=False)
    impressions = models.PositiveIntegerField(default=0)
    clicks = models.PositiveIntegerField(default=0)
    conversions = models.PositiveIntegerField(default=0)
    items_sold = models.PositiveIntegerField(default=0)
    gmv = amount()
    spend = amount()


class AdsCredit(Entity):
    """Crédito de Ads do extrato: recarga paga, recarga automática ou crédito grátis. O extrato não tem código por
    linha, então `position` separa os iguais do mesmo dia e faz o reenvio não duplicar."""

    channel = models.CharField(max_length=20, choices=CHANNELS)
    day = models.DateField()
    kind = models.CharField(max_length=10, choices=[
        (RECHARGE, "Recarga paga"), (AUTOMATIC, "Recarga automática"), (FREE, "Crédito grátis"),
    ])
    amount = amount()
    position = models.PositiveSmallIntegerField()
    batch = models.ForeignKey(ImportBatch, on_delete=models.PROTECT, related_name="credits")

    class Meta:
        ordering = ["day", "kind", "amount", "position"]
        constraints = [
            models.UniqueConstraint(fields=["channel", "day", "kind", "amount", "position"], name="ads_credit_unique"),
            models.CheckConstraint(condition=models.Q(amount__gt=0), name="ads_credit_positive"),
        ]
