from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.common.api.fields import MoneyField

from apps.sales.models import Sale, SaleItem, SaleLabel
from apps.supplies.models import SaleSupply


class ItemInput(serializers.Serializer):
    product_id = serializers.UUIDField()
    quantity = serializers.IntegerField(min_value=1, max_value=1000000)
    unit_price = MoneyField()


PRECO_ZERO = "Informe o preço de venda (maior que zero)."


def preco_positivo(value):
    """Spec 059: registro e correção de venda não aceitam item com preço zero (a prévia e a importação do Mercado
    Livre aceitam)."""
    if value <= 0:
        raise serializers.ValidationError(PRECO_ZERO)
    return value


class SaleItemInput(ItemInput):
    def validate_unit_price(self, value):
        return preco_positivo(value)


class SaleSupplyInput(serializers.Serializer):
    """Insumo usado na venda (spec 024, etapa 3)."""

    supply_id = serializers.UUIDField()
    quantity = serializers.IntegerField(min_value=1, max_value=1000000)


def validate_zpl(value: str) -> str:
    if "\x00" in value:
        raise serializers.ValidationError("O ZPL contém um caractere inválido.")
    upper = value.upper()
    if "^XA" not in upper or "^XZ" not in upper:
        raise serializers.ValidationError("O conteúdo não parece uma etiqueta ZPL completa (^XA ... ^XZ).")
    return value


class LabelFields(serializers.Serializer):
    zpl = serializers.CharField(
        max_length=5_000_000,
        trim_whitespace=False,
        validators=[validate_zpl],
        required=False,
        allow_blank=False,
        write_only=True,
    )
    label_filename = serializers.CharField(max_length=255, required=False, allow_blank=True, write_only=True)
    label_order_id = serializers.CharField(max_length=100, required=False, allow_blank=True, write_only=True)
    label_name = serializers.CharField(max_length=200, required=False, allow_blank=True, write_only=True)
    label_city = serializers.CharField(max_length=120, required=False, allow_blank=True, write_only=True)
    label_state = serializers.CharField(max_length=60, required=False, allow_blank=True, write_only=True)


class SaleInput(LabelFields):
    idempotency_key = serializers.UUIDField()
    channel = serializers.ChoiceField(choices=Sale.Channel.choices)
    reference = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    discount = MoneyField(default=0)
    platform_fee = MoneyField(default=0)
    shipping_cost = MoneyField(default=0)
    items = SaleItemInput(many=True, allow_empty=False)
    supplies = SaleSupplyInput(many=True, required=False, default=list)
    # dia em que a venda aconteceu (spec 042); sem ele, hoje
    sold_on = serializers.DateField(required=False)

    def validate(self, attrs):
        label_fields = ("label_filename", "label_order_id", "label_name", "label_city", "label_state")
        if not attrs.get("zpl") and any(attrs.get(field) for field in label_fields):
            raise serializers.ValidationError({"zpl": "Adicione o código ZPL antes dos dados da etiqueta."})
        return attrs


class SalePreviewInput(serializers.Serializer):
    """Prévia da venda (spec 048): os mesmos campos da venda, sem a chave de tentativa e sem a etiqueta."""

    channel = serializers.ChoiceField(choices=Sale.Channel.choices)
    discount = MoneyField(default=0)
    platform_fee = MoneyField(default=0)
    shipping_cost = MoneyField(default=0)
    items = ItemInput(many=True, allow_empty=False)
    supplies = SaleSupplyInput(many=True, required=False, default=list)
    sold_on = serializers.DateField(required=False)


class SalePreviewWarning(serializers.Serializer):
    product_id = serializers.CharField()
    code = serializers.ChoiceField(choices=["preco_zero", "abaixo_do_custo"])
    unit_cost = serializers.DecimalField(max_digits=14, decimal_places=2)


class SalePreviewOutput(serializers.Serializer):
    """Números da venda antes de confirmar: custo é estimativa (o custo médio de agora)."""

    gross = serializers.DecimalField(max_digits=14, decimal_places=2)
    net = serializers.DecimalField(max_digits=14, decimal_places=2)
    items_cost = serializers.DecimalField(max_digits=14, decimal_places=2)
    supplies_cost = serializers.DecimalField(max_digits=14, decimal_places=2)
    profit = serializers.DecimalField(max_digits=14, decimal_places=2)
    margin = serializers.DecimalField(max_digits=8, decimal_places=1, allow_null=True)
    warnings = SalePreviewWarning(many=True)


class LastPrice(serializers.Serializer):
    unit_price = serializers.DecimalField(max_digits=14, decimal_places=2)
    sold_on = serializers.DateField()
    channel = serializers.ChoiceField(choices=Sale.Channel.choices)


class ProductLastPrices(serializers.Serializer):
    """Último preço de venda de um produto (spec 059): o geral e o de cada canal em que já foi vendido."""

    product_id = serializers.UUIDField()
    last = LastPrice()
    by_channel = serializers.DictField(child=LastPrice())


class LastPricesOutput(serializers.Serializer):
    results = ProductLastPrices(many=True)


class ReceiveInput(serializers.Serializer):
    """Marcar como recebida (spec 044): `received_on` é o dia em que o dinheiro entrou; sem ele, hoje."""

    received_on = serializers.DateField(required=False)


class ReceivablesQuery(serializers.Serializer):
    channel = serializers.ChoiceField(choices=Sale.Channel.choices, required=False, allow_blank=True, default="")
    month = serializers.RegexField(r"^20\d\d-(0[1-9]|1[0-2])$", required=False, allow_blank=True, default="",
                                   help_text="Mês do pedido, AAAA-MM; vazio: todos.")


def _amount():
    return serializers.DecimalField(max_digits=16, decimal_places=2)


class ReceivableStage(serializers.Serializer):
    stage = serializers.ChoiceField(choices=["delivered", "on_the_way", "other"])
    count = serializers.IntegerField()
    total = _amount()


class ReceivableMonth(serializers.Serializer):
    month = serializers.CharField()
    partial = serializers.BooleanField()
    received = _amount()
    pending = _amount()
    came_in = _amount()


class ReceivablesOutput(serializers.Serializer):
    """A receber e já pago (spec 067)."""

    total = _amount()
    received = _amount()
    pending = _amount()
    received_count = serializers.IntegerField()
    pending_count = serializers.IntegerField()
    stages = ReceivableStage(many=True)
    came_in = _amount()
    came_in_month = serializers.CharField()
    months = serializers.ListField(child=serializers.CharField())
    monthly = ReceivableMonth(many=True)


class AttachLabelInput(serializers.Serializer):
    """Uma etiqueta do arquivo em lote (spec 071) e o número do pedido lido nela."""

    order_id = serializers.CharField(max_length=100)
    zpl = serializers.CharField(max_length=5_000_000, trim_whitespace=False, validators=[validate_zpl])
    source_name = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class AttachLabelOutput(serializers.Serializer):
    status = serializers.ChoiceField(choices=["saved", "has_label", "not_found", "ambiguous"])
    sale_id = serializers.UUIDField(source="sale.id", allow_null=True, default=None)
    reference = serializers.CharField(source="sale.reference", allow_null=True, default=None)
    sold_on = serializers.DateField(source="sale.sold_on", allow_null=True, default=None)


class SaleLabelInput(serializers.Serializer):
    zpl = serializers.CharField(
        max_length=5_000_000,
        trim_whitespace=False,
        validators=[validate_zpl],
    )
    source_name = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    order_id = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    recipient_name = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")
    recipient_city = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    recipient_state = serializers.CharField(max_length=60, required=False, allow_blank=True, default="")


class SaleLabelSerializer(serializers.ModelSerializer):
    class Meta:
        model = SaleLabel
        fields = [
            "zpl",
            "source_name",
            "order_id",
            "recipient_name",
            "recipient_city",
            "recipient_state",
            "created_at",
            "updated_at",
        ]


class ItemSerialOutput(serializers.Serializer):
    id = serializers.UUIDField()
    unit = serializers.UUIDField(source="unit_id")
    serial = serializers.CharField(source="unit.serial")
    created_at = serializers.DateTimeField()
    returned_at = serializers.DateTimeField(allow_null=True)


class ItemOutput(serializers.ModelSerializer):
    # números de série lidos deste produto no pedido (spec 075), da lista que a tela já trouxe junto com o pedido
    serials = serializers.SerializerMethodField()

    @extend_schema_field(ItemSerialOutput(many=True))
    def get_serials(self, obj):
        links = [link for link in obj.sale.serials.all() if link.product_id == obj.product_id and not link.removed_at]
        return ItemSerialOutput(links, many=True).data

    class Meta:
        model = SaleItem
        fields = ["id", "product", "product_name", "quantity", "unit_price", "unit_cost", "cost_total", "serials",
                  "serials_skipped"]


class StrictInput(serializers.Serializer):
    def to_internal_value(self, data):
        if isinstance(data, dict) and set(data) - set(self.fields):
            raise serializers.ValidationError(
                {"non_field_errors": ["Há campos que não podem ser alterados nesta operação."]}
            )
        return super().to_internal_value(data)


class ItemEditInput(StrictInput):
    """Item na edição da venda (spec 030 e 042): um item que já está na venda (`id`, preço e, opcional, a
    quantidade nova) ou um produto novo (`product_id`, quantidade e preço)."""

    id = serializers.UUIDField(required=False)
    product_id = serializers.UUIDField(required=False)
    quantity = serializers.IntegerField(min_value=1, max_value=1000000, required=False)
    unit_price = MoneyField()

    def validate(self, attrs):
        if bool(attrs.get("id")) == bool(attrs.get("product_id")):
            raise serializers.ValidationError("Informe o item do pedido ou o produto novo, um dos dois.")
        if attrs.get("product_id") and attrs.get("quantity") is None:
            raise serializers.ValidationError({"quantity": "Informe a quantidade do produto novo."})
        return attrs


class SaleEditInput(StrictInput):
    request_key = serializers.UUIDField()
    expected_updated_at = serializers.DateTimeField()
    channel = serializers.ChoiceField(choices=Sale.Channel.choices, required=False)
    reference = serializers.CharField(max_length=100, allow_blank=True, required=False)
    discount = MoneyField(required=False)
    platform_fee = MoneyField(required=False)
    shipping_cost = MoneyField(required=False)
    ads_withheld = MoneyField(required=False)
    items = ItemEditInput(many=True, allow_empty=False, required=False)
    # spec 042: itens a tirar da venda, insumos (lista nova completa) e data da venda
    remove_items = serializers.ListField(child=serializers.UUIDField(), required=False, max_length=200)
    supplies = SaleSupplyInput(many=True, required=False)
    sold_on = serializers.DateField(required=False)


class SaleSupplyOutput(serializers.ModelSerializer):
    # quanto faltou de saldo na hora da venda (0 quando baixou tudo o que foi pedido)
    shortfall = serializers.SerializerMethodField()

    class Meta:
        model = SaleSupply
        fields = ["supply", "supply_name", "requested", "taken", "shortfall", "zero_cost_qty", "unit_cost", "cost_total"]

    def get_shortfall(self, line) -> int:
        return line.requested - line.taken


class SaleSerializer(serializers.ModelSerializer):
    items = ItemOutput(many=True, read_only=True)
    supplies = SaleSupplyOutput(source="supply_lines", many=True, read_only=True)
    has_label = serializers.SerializerMethodField()
    label_order_id = serializers.SerializerMethodField()
    label_filename = serializers.SerializerMethodField()
    # estimativa (spec 065), só na lista; nulo em pedido sem marketplace, cancelado ou em mês sem relatório de Ads
    ads_estimated = serializers.SerializerMethodField()
    profit_after_ads = serializers.SerializerMethodField()

    def get_ads_estimated(self, obj) -> str | None:
        found = self.context.get("ads", {}).get(obj.pk)
        return str(found[0]) if found else None

    def get_profit_after_ads(self, obj) -> str | None:
        found = self.context.get("ads", {}).get(obj.pk)
        return str(found[1]) if found else None

    @staticmethod
    def _label(obj):
        try:
            return obj.label
        except SaleLabel.DoesNotExist:
            return None

    def get_has_label(self, obj) -> bool:
        return self._label(obj) is not None

    def get_label_order_id(self, obj) -> str:
        label = self._label(obj)
        return label.order_id if label else ""

    def get_label_filename(self, obj) -> str:
        label = self._label(obj)
        return label.source_name if label else ""

    class Meta:
        model = Sale
        exclude = ["request_hash"]
