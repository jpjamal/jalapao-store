from django.utils import timezone
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.common.api.fields import MoneyField

from apps.inventory.domain.adjustments import BLOCKED_REASON_MESSAGE, is_blocked_entry
from apps.inventory.models import Movement, Receipt, SaleSerial, SerialEvent, SerialUnit
from apps.inventory.services import adjust_stock
from apps.supplies.models import ProductionSupply


class MovementSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    unit_cost = MoneyField(required=False, write_only=True)

    class Meta:
        model = Movement
        fields = [
            "id",
            "product",
            "product_name",
            "delta",
            "reason",
            "balance_after",
            "sale",
            "actor",
            "created_at",
            "unit_cost",
            "receipt",
            "value_delta",
            "value_after",
        ]
        read_only_fields = [
            "id",
            "balance_after",
            "sale",
            "actor",
            "created_at",
            "receipt",
            "value_delta",
            "value_after",
        ]

    def validate(self, attrs):
        # ajuste não é caminho para compra nem produção (spec 051)
        if is_blocked_entry(attrs["delta"], attrs["reason"]):
            raise serializers.ValidationError({"reason": BLOCKED_REASON_MESSAGE})
        return attrs

    def create(self, data):
        return adjust_stock(
            product_id=data["product"].id,
            delta=data["delta"],
            reason=data["reason"],
            actor=self.context["request"].user,
            unit_cost=data.get("unit_cost"),
        )


class ReceiptInput(serializers.Serializer):
    idempotency_key = serializers.UUIDField()
    product_id = serializers.UUIDField()
    kind = serializers.ChoiceField(choices=Receipt.Kind.choices)
    quantity = serializers.IntegerField(min_value=1, max_value=1000000)
    unit_cost = MoneyField()
    occurred_on = serializers.DateField()
    supplier = serializers.CharField(max_length=200, allow_blank=True, default="")
    reference = serializers.CharField(max_length=100, allow_blank=True, default="")
    notes = serializers.CharField(max_length=500, allow_blank=True, default="")
    # produção: dar baixa no filamento e nos componentes da peça (spec 041). Desligar serve para lançar
    # peças que já estavam prontas antes, cujos insumos já saíram do estoque.
    consume_supplies = serializers.BooleanField(default=True)
    # produção: gerar um número de série por unidade, para a etiqueta (spec 076)
    generate_serials = serializers.BooleanField(default=False)

    def validate_occurred_on(self, value):
        if value > timezone.localdate():
            raise serializers.ValidationError("Entrada não pode ter data futura.")
        return value


class PaymentInput(serializers.Serializer):
    occurred_on = serializers.DateField()


class ProductionSupplyOutput(serializers.ModelSerializer):
    """Insumo que a produção tirou do estoque (spec 041)."""

    class Meta:
        model = ProductionSupply
        fields = ["supply", "supply_name", "unit", "requested", "taken"]


class ReceiptSerializer(serializers.ModelSerializer):
    supply_lines = ProductionSupplyOutput(many=True, read_only=True)
    # números gerados na produção, em ordem (spec 076)
    serials = serializers.SerializerMethodField()

    def get_serials(self, obj) -> list[str]:
        return sorted(unit.serial for unit in obj.serial_units.all())

    class Meta:
        model = Receipt
        exclude = ["request_hash"]


class SerialEventOutput(serializers.ModelSerializer):
    kind_label = serializers.CharField(source="get_kind_display", read_only=True)
    sale_reference = serializers.SerializerMethodField()
    sale_sold_on = serializers.DateField(source="sale.sold_on", read_only=True, allow_null=True, default=None)
    actor_name = serializers.CharField(source="actor.username", read_only=True)

    def get_sale_reference(self, obj) -> str:
        sale = obj.sale
        return (sale.reference or sale.external_id) if sale else ""

    class Meta:
        model = SerialEvent
        fields = ["kind", "kind_label", "created_at", "sale", "sale_reference", "sale_sold_on", "receipt", "notes",
                  "actor_name"]


class OpenSaleOutput(serializers.Serializer):
    id = serializers.UUIDField()
    reference = serializers.CharField()
    sold_on = serializers.DateField()
    status = serializers.CharField()


class SerialUnitSerializer(serializers.ModelSerializer):
    """Unidade com número de série e o histórico (specs 075 e 076). `open_sale`: pedido em que ela saiu e ainda não
    voltou, que é o que a conferência da devolução mostra."""

    product_name = serializers.CharField(source="product.name", read_only=True)
    product_sku = serializers.CharField(source="product.sku", read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    events = SerialEventOutput(many=True, read_only=True)
    open_sale = serializers.SerializerMethodField()

    @extend_schema_field(OpenSaleOutput(allow_null=True))
    def get_open_sale(self, obj):
        links = [link for link in obj.sales.all() if not link.removed_at and not link.returned_at]
        if not links:
            return None
        sale = max(links, key=lambda link: link.created_at).sale
        return {"id": sale.id, "reference": sale.reference or sale.external_id, "sold_on": sale.sold_on,
                "status": "deleted" if sale.deleted_at else sale.status}

    class Meta:
        model = SerialUnit
        fields = ["id", "product", "product_name", "product_sku", "serial", "source", "status", "status_label",
                  "created_at", "events", "open_sale"]


class SaleSerialInput(serializers.Serializer):
    product_id = serializers.UUIDField()
    serial = serializers.CharField(max_length=200, allow_blank=True)


class SaleSkipInput(serializers.Serializer):
    product_id = serializers.UUIDField()


class ReturnInput(serializers.Serializer):
    notes = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")


class SaleSerialOutput(serializers.ModelSerializer):
    serial = serializers.CharField(source="unit.serial", read_only=True)

    class Meta:
        model = SaleSerial
        fields = ["id", "unit", "product", "serial", "created_at", "returned_at"]
