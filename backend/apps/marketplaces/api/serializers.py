from rest_framework import serializers

from apps.catalog.models import Product
from apps.finance.models import CashCategory
from apps.marketplaces.domain.orders import STATUSES
from apps.marketplaces.models import CHANNELS, ChannelSettings, ImportBatch, MarketplaceOrder, ShopListing
from apps.marketplaces.services import orders, payments

SITUATIONS = [(code, code) for code in orders.SITUATIONS]
ACTIONS = [(code, code) for code in orders.ACTIONS]


def amount(**kwargs):
    return serializers.DecimalField(max_digits=16, decimal_places=2, **kwargs)


def share(**kwargs):
    """Percentual com uma casa; nulo quando não há base."""
    return serializers.DecimalField(max_digits=16, decimal_places=1, allow_null=True, **kwargs)


class ChannelQuery(serializers.Serializer):
    channel = serializers.ChoiceField(choices=CHANNELS, default="shopee")


class ImportInput(serializers.Serializer):
    file = serializers.FileField()
    # tipos aceitos no bloco de onde veio o envio (spec 071), separados por vírgula; vazio aceita qualquer um
    expect = serializers.CharField(required=False, allow_blank=True, default="")

    def validate_expect(self, value):
        kinds = [kind.strip() for kind in value.split(",") if kind.strip()]
        valid = {choice for choice, _ in ImportBatch.Kind.choices}
        if any(kind not in valid for kind in kinds):
            raise serializers.ValidationError("Tipo de arquivo desconhecido.")
        return kinds


class LastImportsSerializer(serializers.Serializer):
    """Quando foi o último envio de cada tipo (spec 071)."""

    orders = serializers.DateTimeField(allow_null=True)
    balance = serializers.DateTimeField(allow_null=True)
    general = serializers.DateTimeField(allow_null=True)
    detailed = serializers.DateTimeField(allow_null=True)
    statement = serializers.DateTimeField(allow_null=True)


class ImportBatchSerializer(serializers.ModelSerializer):
    kind_label = serializers.CharField(source="get_kind_display", read_only=True)
    actor_name = serializers.CharField(source="actor.get_username", read_only=True)

    class Meta:
        model = ImportBatch
        fields = ["id", "channel", "kind", "kind_label", "file_name", "summary", "actor_name", "created_at"]
        read_only_fields = fields


class OrderLineSerializer(serializers.Serializer):
    title = serializers.CharField()
    variation = serializers.CharField()
    quantity = serializers.IntegerField()


class CaseSaleSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    reference = serializers.CharField()
    sold_on = serializers.DateField()
    net = amount()
    ads_withheld = amount()
    received = serializers.BooleanField()


class CaseProductSerializer(serializers.Serializer):
    name = serializers.CharField()
    units = serializers.IntegerField()


class CaseSerializer(serializers.Serializer):
    """Um pedido para conferir."""

    id = serializers.UUIDField()
    order_id = serializers.CharField()
    ordered_on = serializers.DateField()
    status = serializers.ChoiceField(choices=STATUSES)
    status_label = serializers.CharField()
    situation = serializers.ChoiceField(choices=SITUATIONS)
    actions = serializers.ListField(child=serializers.ChoiceField(choices=ACTIONS))
    suggested = serializers.ChoiceField(choices=ACTIONS, allow_null=True)
    hint = serializers.ChoiceField(choices=ACTIONS, allow_null=True)
    message = serializers.CharField(allow_blank=True)
    lines = OrderLineSerializer(many=True)
    products = CaseProductSerializer(many=True)
    gross = amount()
    fees = amount()
    seller_discount = amount()
    return_shipping = amount()
    net = amount()
    difference = amount()
    unusual = serializers.BooleanField()
    sale = CaseSaleSerializer(allow_null=True)


class ReconciliationSerializer(serializers.Serializer):
    orders = CaseSerializer(many=True)
    checked = serializers.IntegerField()
    unpaid = serializers.IntegerField()
    cancelled = serializers.IntegerField()
    returned = serializers.IntegerField()


class ChoiceInput(serializers.Serializer):
    id = serializers.UUIDField()
    action = serializers.ChoiceField(choices=ACTIONS)
    sale_id = serializers.UUIDField(required=False, allow_null=True)


class ApplyInput(ChannelQuery):
    orders = ChoiceInput(many=True, allow_empty=False, max_length=orders.MAX_ORDERS)


class FailureSerializer(serializers.Serializer):
    order_id = serializers.CharField()
    message = serializers.CharField()


class ApplyResultSerializer(serializers.Serializer):
    applied = serializers.IntegerField()
    failed = FailureSerializer(many=True)


class ProductLinkSerializer(serializers.Serializer):
    listing_id = serializers.UUIDField()
    title = serializers.CharField()
    item_id = serializers.CharField(allow_blank=True)
    variation = serializers.CharField(allow_blank=True)
    orders = serializers.IntegerField()
    units = serializers.IntegerField()
    product_id = serializers.UUIDField(allow_null=True)
    product_name = serializers.CharField(allow_blank=True)
    suggestion_id = serializers.UUIDField(allow_null=True)
    suggested_by = serializers.ChoiceField(choices=["sku", "name"], allow_blank=True)
    shop_sku = serializers.CharField(allow_blank=True, help_text="O que escrever no campo SKU do anúncio.")
    channel_sku = serializers.CharField(allow_blank=True, help_text="Como veio no pedido mais recente.")
    sku_status = serializers.ChoiceField(
        choices=["ok", "missing", "different", "other_product", "no_orders"], allow_blank=True
    )


class ProductLinksSerializer(serializers.Serializer):
    results = ProductLinkSerializer(many=True)


class ProductLinkInput(serializers.Serializer):
    listing = serializers.PrimaryKeyRelatedField(queryset=ShopListing.objects.all())
    variation = serializers.CharField(max_length=150, allow_blank=True, default="")
    product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.all())
    units = serializers.IntegerField(min_value=1, max_value=1000, default=1)


class MissingRechargeSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    day = serializers.DateField()
    amount = amount()


class ExtraRechargeSerializer(serializers.Serializer):
    day = serializers.DateField()
    amount = amount()
    description = serializers.CharField()


class RechargesSerializer(serializers.Serializer):
    """Recargas pagas do extrato de Ads diante do Caixa."""

    configured = serializers.BooleanField()
    until = serializers.DateField(allow_null=True)
    count = serializers.IntegerField()
    total = amount()
    found = serializers.IntegerField()
    missing = MissingRechargeSerializer(many=True)
    extra = ExtraRechargeSerializer(many=True)


class LaunchInput(ChannelQuery):
    recharges = serializers.ListField(child=serializers.UUIDField(), allow_empty=False, max_length=200)


class LaunchResultSerializer(serializers.Serializer):
    created = serializers.IntegerField()


class PaymentRowSerializer(serializers.Serializer):
    """Um pedido da loja diante do balanço (spec 067)."""

    sale = serializers.UUIDField()
    order_id = serializers.CharField()
    action = serializers.ChoiceField(choices=payments.ACTIONS, allow_blank=True)
    sold_on = serializers.DateField()
    net = amount()
    received_on = serializers.DateField(allow_null=True)
    paid_on = serializers.DateField(allow_null=True)
    paid = amount(allow_null=True)
    difference = amount(allow_null=True)
    message = serializers.CharField(allow_blank=True)


class UnknownPaymentSerializer(serializers.Serializer):
    order_id = serializers.CharField()
    paid_on = serializers.DateField()
    paid = amount()
    reason = serializers.ChoiceField(choices=["missing", "pending", "cancelled"])


class PaymentsSerializer(serializers.Serializer):
    until = serializers.DateField(allow_null=True)
    settled = serializers.IntegerField()
    receive = PaymentRowSerializer(many=True)
    fix = PaymentRowSerializer(many=True)
    reopen = PaymentRowSerializer(many=True)
    problems = PaymentRowSerializer(many=True)
    unknown = UnknownPaymentSerializer(many=True)


class PaymentChoiceInput(serializers.Serializer):
    sale = serializers.UUIDField()
    action = serializers.ChoiceField(choices=payments.ACTIONS)


class PaymentsInput(ChannelQuery):
    payments = PaymentChoiceInput(many=True, allow_empty=False, max_length=payments.MAX_SALES)


class CreditSerializer(serializers.Serializer):
    configured = serializers.BooleanField()
    until = serializers.DateField(allow_null=True)
    recharged = amount()
    withheld = amount()
    free = amount()
    spent = amount()
    balance = amount()


class ChannelSettingsSerializer(serializers.ModelSerializer):
    ads_percent = serializers.DecimalField(max_digits=5, decimal_places=2, min_value=0, max_value=30, required=False)
    ads_category = serializers.PrimaryKeyRelatedField(
        queryset=CashCategory.objects.all(), allow_null=True, required=False
    )
    ads_category_name = serializers.CharField(source="ads_category.name", read_only=True, default="")
    suggested_category = serializers.SerializerMethodField()

    class Meta:
        model = ChannelSettings
        fields = [
            "channel", "counting_from", "ads_percent", "ads_category", "ads_category_name", "suggested_category",
        ]
        read_only_fields = ["channel", "counting_from"]

    def get_suggested_category(self, obj) -> str | None:
        from apps.marketplaces.services.channel import suggested_ads_category

        found = None if obj.ads_category_id else suggested_ads_category(obj.channel)
        return str(found.pk) if found else None


class TotalsSerializer(serializers.Serializer):
    orders = serializers.IntegerField()
    units = serializers.IntegerField()
    gross = amount()
    discount = amount()
    fees = amount()
    shipping = amount()
    cost = amount()
    supplies = amount()
    withheld = amount()
    profit_before = amount()
    ads = amount()
    profit_after = amount()
    ads_share = share()
    margin_after = share()


class ChannelTotalsSerializer(TotalsSerializer):
    channel = serializers.ChoiceField(choices=CHANNELS)
    label = serializers.CharField()


class AdsMonthSerializer(serializers.Serializer):
    month = serializers.CharField()
    partial = serializers.BooleanField()
    estimated = serializers.BooleanField()
    gross = amount()
    profit_before = amount()
    ads = amount()
    profit_after = amount()


class ProductResultSerializer(serializers.Serializer):
    name = serializers.CharField()
    products = serializers.ListField(child=serializers.CharField())
    linked = serializers.BooleanField()
    units = serializers.IntegerField()
    orders = serializers.IntegerField()
    gross = amount()
    profit_before = amount()
    ads = amount()
    profit_after = amount()
    margin_after = share()
    ads_per_unit = amount(allow_null=True)
    ads_share = share()
    clicks = serializers.IntegerField()
    impressions = serializers.IntegerField()
    ads_items = serializers.IntegerField()
    ads_gmv = amount()
    roas = amount(allow_null=True)


class CoverageSerializer(serializers.Serializer):
    gaps = serializers.ListField(child=serializers.ListField(child=serializers.DateField()))
    last_day = serializers.DateField(allow_null=True)
    open_days = serializers.ListField(child=serializers.DateField())


class PerformanceSerializer(serializers.Serializer):
    start = serializers.DateField()
    end = serializers.DateField()
    counting_from = serializers.DateField(allow_null=True)
    totals = TotalsSerializer()
    unallocated = amount()
    estimated = serializers.BooleanField()
    monthly = AdsMonthSerializer(many=True)
    channels = ChannelTotalsSerializer(many=True)
    products = ProductResultSerializer(many=True)
    coverage = CoverageSerializer()
    credit = CreditSerializer(allow_null=True)


class MarketplaceOrderSerializer(serializers.ModelSerializer):
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    ordered_on = serializers.SerializerMethodField()
    fees = amount(read_only=True)
    lines = OrderLineSerializer(many=True, read_only=True)
    sold_on = serializers.DateField(source="sale.sold_on", read_only=True, default=None, allow_null=True)
    sale_status = serializers.CharField(source="sale.status", read_only=True, default=None, allow_null=True)
    sale_net = amount(source="sale.net", read_only=True, default=None, allow_null=True)
    profit = amount(source="sale.profit", read_only=True, default=None, allow_null=True)
    ads_withheld = amount(source="sale.ads_withheld", read_only=True, default=None, allow_null=True)
    # gasto do anúncio no mês ÷ unidades vendidas: a Shopee não informa o gasto por pedido. Nulo: sem relatório do mês
    ads_estimated = serializers.SerializerMethodField()
    profit_after_ads = serializers.SerializerMethodField()

    class Meta:
        model = MarketplaceOrder
        fields = [
            "id", "channel", "order_id", "ordered_on", "status", "status_display", "cancel_reason", "lines", "gross",
            "seller_discount", "commission", "service_fee", "transaction_fee", "fees", "return_shipping", "net",
            "sale", "sold_on", "sale_status", "sale_net", "profit", "ads_withheld", "ads_estimated",
            "profit_after_ads",
        ]
        read_only_fields = fields

    def get_ordered_on(self, obj) -> str:
        from django.utils import timezone

        return str(timezone.localdate(obj.ordered_at))

    def get_ads_estimated(self, obj) -> str | None:
        found = self.context.get("ads", {}).get(obj.sale_id)
        return str(found[0]) if found else None

    def get_profit_after_ads(self, obj) -> str | None:
        found = self.context.get("ads", {}).get(obj.sale_id)
        return str(found[1]) if found else None
