from decimal import Decimal

from django.db import IntegrityError, transaction
from drf_spectacular.utils import extend_schema_field
from PIL import Image, UnidentifiedImageError
from rest_framework import serializers

from apps.common.api.fields import money_limits

from apps.common.domain.money import money
from apps.catalog.domain.gtin import gtin_error, normalize_gtin
from apps.catalog.domain.pricing import filament_cost, margin
from apps.catalog.kits import kit_available, kit_cost, part_cost
from apps.catalog.models import (
    Category,
    KitPart,
    ListingDraft,
    ListingDraftImage,
    PrintingComponent,
    PrintingFilament,
    PrintingProfile,
    Product,
    ProductImage,
    default_category,
    printing_category,
)
from apps.supplies.domain.pricing import price_per_kg
from apps.supplies.models import Supply
from apps.supplies.services import set_product_supplies
from apps.inventory.models import Stock
from apps.inventory.domain.coverage import days_left


MAX_FILAMENT_LINES = 8
MAX_COMPONENT_LINES = 20


class PrintingFilamentSerializer(serializers.ModelSerializer):
    filament = serializers.PrimaryKeyRelatedField(queryset=Supply.objects.select_related("category"))
    filament_name = serializers.CharField(source="filament.name", read_only=True)
    material = serializers.CharField(source="filament.material", read_only=True)
    color = serializers.CharField(source="filament.color", read_only=True)
    price_per_kg = serializers.SerializerMethodField()
    price_outdated = serializers.SerializerMethodField()
    # só na entrada: o dono pediu para trazer o preço atual do filamento para esta linha
    refresh_price = serializers.BooleanField(write_only=True, required=False, default=False)

    class Meta:
        model = PrintingFilament
        fields = [
            "filament", "filament_name", "material", "color", "grams", "roll_price", "roll_weight_g",
            "price_per_kg", "price_outdated", "refresh_price",
        ]
        read_only_fields = ["roll_price", "roll_weight_g"]

    def get_price_per_kg(self, line) -> str:
        return f"{price_per_kg(line.roll_price, line.roll_weight_g):.2f}"

    def get_price_outdated(self, line) -> bool:
        supply = line.filament
        return line.roll_price != supply.roll_price or line.roll_weight_g != supply.roll_weight_g

    def validate_filament(self, supply):
        if not supply.category.is_filament or supply.roll_price is None or not supply.roll_weight_g:
            raise serializers.ValidationError("Escolha um insumo de filamento, com preço e peso do rolo.")
        return supply


class PrintingComponentSerializer(serializers.ModelSerializer):
    """Componente que vai dentro da peça 3D (spec 041): LED, parafuso, cabo. O custo unitário é copiado do
    insumo quando a linha é salva; depois, mudar o insumo só avisa (`price_outdated`)."""

    supply = serializers.PrimaryKeyRelatedField(queryset=Supply.objects.select_related("category"))
    supply_name = serializers.CharField(source="supply.name", read_only=True)
    unit = serializers.CharField(source="supply.unit", read_only=True)
    quantity = serializers.IntegerField(min_value=1, max_value=1000)
    price_outdated = serializers.SerializerMethodField()
    # só na entrada: o dono pediu para trazer o custo atual do insumo para esta linha
    refresh_price = serializers.BooleanField(write_only=True, required=False, default=False)

    class Meta:
        model = PrintingComponent
        fields = ["supply", "supply_name", "unit", "quantity", "unit_cost", "price_outdated", "refresh_price"]
        read_only_fields = ["unit_cost"]

    def get_price_outdated(self, line) -> bool:
        return line.unit_cost != money(line.supply.unit_cost or 0)

    def validate_supply(self, supply):
        if supply.category.is_filament:
            raise serializers.ValidationError("Filamento entra nas linhas de filamento, em gramas.")
        return supply


class PrintingSerializer(serializers.ModelSerializer):
    filaments = PrintingFilamentSerializer(many=True, required=False)
    components = PrintingComponentSerializer(many=True, required=False)

    class Meta:
        model = PrintingProfile
        exclude = ["id", "product"]
        # custos em dinheiro com o teto de valor (spec 043); potência, tempo e margem não são dinheiro
        extra_kwargs = {
            "weight_g": {"required": False},
            "filament_price_kg": money_limits(),
            "energy_price_kwh": money_limits(),
            "labor_cost": money_limits(),
            "fixed_cost": money_limits(),
        }

    def validate_components(self, lines):
        if len(lines) > MAX_COMPONENT_LINES:
            raise serializers.ValidationError(f"Use no máximo {MAX_COMPONENT_LINES} componentes por peça.")
        ids = [line["supply"].pk for line in lines]
        if len(ids) != len(set(ids)):
            raise serializers.ValidationError("Não repita o mesmo componente na peça.")
        product = getattr(self.parent, "instance", None)
        profile = PrintingProfile.objects.filter(product=product).first() if product else None
        already = set(profile.components.values_list("supply_id", flat=True)) if profile else set()
        for line in lines:
            supply = line["supply"]
            if not supply.active and supply.pk not in already:
                raise serializers.ValidationError(f"O insumo {supply.name} está inativo.")
        return lines

    def validate_filaments(self, lines):
        if len(lines) > MAX_FILAMENT_LINES:
            raise serializers.ValidationError(f"Use no máximo {MAX_FILAMENT_LINES} filamentos por peça.")
        ids = [line["filament"].pk for line in lines]
        if len(ids) != len(set(ids)):
            raise serializers.ValidationError("Não repita o mesmo filamento na peça.")
        product = getattr(self.parent, "instance", None)
        profile = PrintingProfile.objects.filter(product=product).first() if product else None
        already = set(profile.filaments.values_list("filament_id", flat=True)) if profile else set()
        for line in lines:
            supply = line["filament"]
            if not supply.active and supply.pk not in already:
                raise serializers.ValidationError(f"O filamento {supply.name} está inativo.")
        return lines


class CategorySerializer(serializers.ModelSerializer):
    products_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Category
        fields = ["id", "name", "uses_printing_profile", "active", "products_count", "created_at", "updated_at"]
        read_only_fields = ["id", "products_count", "created_at", "updated_at"]

    def validate_name(self, value):
        name = " ".join(value.split())
        if not name:
            raise serializers.ValidationError("Informe o nome da categoria.")
        outras = Category.objects.all()
        if self.instance:
            outras = outras.exclude(pk=self.instance.pk)
        # casefold no Python: o iexact do SQLite não ignora maiúscula acentuada (Ô x ô)
        if any(nome.casefold() == name.casefold() for nome in outras.values_list("name", flat=True)):
            raise serializers.ValidationError("Já existe uma categoria com este nome.")
        return name

    def validate(self, attrs):
        flag = attrs.get("uses_printing_profile")
        if (
            self.instance
            and flag is not None
            and flag != self.instance.uses_printing_profile
            and self.instance.products.exists()
        ):
            raise serializers.ValidationError(
                {"uses_printing_profile": "A categoria já tem produtos: não dá para mudar o uso dos parâmetros 3D."}
            )
        return attrs


class DefaultSupplySerializer(serializers.Serializer):
    """Uma linha da embalagem padrão do produto (spec 040), por unidade vendida."""

    supply = serializers.PrimaryKeyRelatedField(queryset=Supply.objects.select_related("category"))
    supply_name = serializers.CharField(source="supply.name", read_only=True)
    quantity = serializers.IntegerField(min_value=1, max_value=1000)

    def validate_supply(self, supply):
        if supply.category.is_filament:
            raise serializers.ValidationError("Filamento não entra na embalagem padrão: o custo dele já está na peça.")
        return supply


class KitPartSerializer(serializers.Serializer):
    """Uma peça do kit (spec 069): o produto e quantos saem por kit vendido."""

    part = serializers.PrimaryKeyRelatedField(queryset=Product.objects.select_related("stock"))
    part_name = serializers.CharField(source="part.name", read_only=True)
    part_sku = serializers.CharField(source="part.sku", read_only=True)
    quantity = serializers.IntegerField(min_value=1, max_value=1000)
    part_quantity = serializers.SerializerMethodField()
    part_cost = serializers.SerializerMethodField()

    @extend_schema_field(serializers.IntegerField())
    def get_part_quantity(self, obj):
        stock = getattr(obj.part, "stock", None)
        return stock.quantity if stock else 0

    @extend_schema_field(serializers.DecimalField(max_digits=18, decimal_places=6))
    def get_part_cost(self, obj):
        return str(part_cost(obj.part))


class ProductSerializer(serializers.ModelSerializer):
    category = serializers.PrimaryKeyRelatedField(queryset=Category.objects.all(), required=False)
    category_name = serializers.CharField(source="category.name", read_only=True)
    gtin = serializers.CharField(max_length=30, required=False, allow_null=True, allow_blank=True)
    printing = PrintingSerializer(required=False, allow_null=True)
    # no kit (spec 069): quantos dá para montar com as peças, e o custo é a soma delas
    quantity = serializers.SerializerMethodField()
    stock_value = serializers.DecimalField(
        source="stock.value", max_digits=14, decimal_places=2, read_only=True, default=0
    )
    average_cost = serializers.SerializerMethodField()
    is_kit = serializers.BooleanField(required=False)
    kit_parts = KitPartSerializer(many=True, required=False)
    # copiar produto (spec 070): de qual produto veio a cópia e se as fotos vêm junto; só na criação
    copied_from = serializers.PrimaryKeyRelatedField(
        queryset=Product.objects.all(), write_only=True, required=False, allow_null=True
    )
    copy_images = serializers.BooleanField(write_only=True, required=False, default=False)
    # embalagem padrão: insumos sugeridos na venda deste produto (spec 040)
    default_supplies = DefaultSupplySerializer(many=True, required=False)
    # primeira foto, para a miniatura da lista (spec 052)
    cover_image = serializers.SerializerMethodField()
    # margem antes de taxas e cobertura do estoque (spec 054)
    margin = serializers.SerializerMethodField()
    sold_60d = serializers.SerializerMethodField()
    days_left = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = [
            "id",
            "sku",
            "gtin",
            "name",
            "category",
            "category_name",
            "brand",
            "model",
            "weight_g",
            "description",
            "cost_price",
            "sale_price",
            "active",
            "printing",
            "is_kit",
            "kit_parts",
            "copied_from",
            "copy_images",
            "quantity",
            "stock_value",
            "average_cost",
            "default_supplies",
            "cover_image",
            "margin",
            "sold_60d",
            "days_left",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "sku", "created_at", "updated_at"]
        extra_kwargs = {"cost_price": money_limits(), "sale_price": money_limits()}

    @extend_schema_field(serializers.UUIDField(allow_null=True))
    def get_cover_image(self, obj):
        return first_image_id(obj)

    @extend_schema_field(serializers.DecimalField(max_digits=7, decimal_places=1, allow_null=True))
    def get_margin(self, obj):
        value = margin(obj.sale_price, obj.cost_price)
        return None if value is None else str(value)

    @extend_schema_field(serializers.IntegerField())
    def get_sold_60d(self, obj):
        # a lista e o detalhe trazem anotado; depois de criar ou editar, conta aqui
        sold = getattr(obj, "sold_60d", None)
        return sold if sold is not None else sold_in_window(obj)

    @extend_schema_field(serializers.IntegerField(allow_null=True))
    def get_days_left(self, obj):
        return days_left(self.get_quantity(obj), self.get_sold_60d(obj))

    @extend_schema_field(serializers.IntegerField())
    def get_quantity(self, obj):
        available = getattr(obj, "available", None)
        if available is not None:
            return available
        if obj.is_kit:
            return kit_available(obj)
        stock = getattr(obj, "stock", None)
        return stock.quantity if stock else 0

    @extend_schema_field(serializers.DecimalField(max_digits=18, decimal_places=6))
    def get_average_cost(self, obj):
        if obj.is_kit:
            return str(kit_cost(obj))
        stock = getattr(obj, "stock", None)
        return str(stock.average_cost if stock else Decimal(0))

    def validate_gtin(self, value):
        code = normalize_gtin(value)
        if not code:
            return None
        erro = gtin_error(code)
        if erro:
            raise serializers.ValidationError(erro)
        outros = Product.objects.filter(gtin=code)
        if self.instance:
            outros = outros.exclude(pk=self.instance.pk)
        if outros.exists():
            raise serializers.ValidationError("Já existe um produto com este código de barras.")
        return code

    def validate(self, attrs):
        category = attrs.get("category")
        if category is None:
            if self.instance:
                category = self.instance.category
            else:
                # sem categoria: parâmetros 3D levam à de produção 3D, o resto à comum
                category = printing_category() if attrs.get("printing") else default_category()
                attrs["category"] = category
        elif not category.active and (not self.instance or self.instance.category_id != category.pk):
            raise serializers.ValidationError({"category": "Esta categoria está inativa."})
        profile = attrs.get("printing", getattr(self.instance, "printing", None))
        if category.uses_printing_profile and not profile:
            raise serializers.ValidationError({"printing": "Preencha os parâmetros de impressão 3D."})
        sent = attrs.get("printing")
        if category.uses_printing_profile and sent is not None and not sent.get("filaments"):
            existing = getattr(self.instance, "printing", None)
            if sent.get("weight_g") is None and not (existing and existing.weight_g):
                raise serializers.ValidationError(
                    {"printing": {"weight_g": "Informe o peso da peça ou escolha os filamentos."}}
                )
        if not category.uses_printing_profile and attrs.get("printing"):
            raise serializers.ValidationError({"printing": "Parâmetros 3D só valem em categoria de impressão 3D."})
        self._validate_kit(attrs, category)
        source = attrs.get("copied_from")
        if self.instance and ("copied_from" in attrs or attrs.get("copy_images")):
            raise serializers.ValidationError({"copied_from": "A cópia só vale ao criar um produto."})
        if source and (attrs.get("name") or "").strip().casefold() == source.name.strip().casefold():
            raise serializers.ValidationError(
                {"name": "Troque o nome: ele está igual ao do produto copiado (ex.: com a cor ou o modelo)."}
            )
        return attrs

    def _validate_kit(self, attrs, category):
        """Kit (spec 069): só com peças, que não são kits nem o próprio produto; virar ou deixar de ser kit só antes de o
        produto ter estoque ou venda, para o histórico não mudar de sentido."""
        from apps.inventory.models import Movement
        from apps.sales.models import SaleItem

        instance = self.instance
        is_kit = attrs.get("is_kit", instance.is_kit if instance else False)
        if instance and is_kit != instance.is_kit:
            if Movement.objects.filter(product=instance).exists() or SaleItem.objects.filter(product=instance).exists():
                raise serializers.ValidationError(
                    {"is_kit": "Este produto já teve estoque ou venda: não dá para mudar se ele é kit. Crie um produto novo."}
                )
            if is_kit and instance.in_kits.exists():
                raise serializers.ValidationError({"is_kit": "Este produto é peça de um kit: ele não pode virar kit."})
        parts = attrs.get("kit_parts")
        if not is_kit:
            if parts:
                raise serializers.ValidationError({"kit_parts": "Só kit tem peças. Marque “É um kit”."})
            return
        if category.uses_printing_profile:
            raise serializers.ValidationError({"is_kit": "Kit não usa parâmetros 3D: escolha uma categoria sem eles."})
        if parts is None:
            if instance and instance.kit_parts.exists():
                return
            parts = []
        if not parts:
            raise serializers.ValidationError({"kit_parts": "Escolha ao menos uma peça do kit."})
        chosen = [line["part"] for line in parts]
        if len({p.pk for p in chosen}) != len(chosen):
            raise serializers.ValidationError({"kit_parts": "A mesma peça aparece duas vezes."})
        for part in chosen:
            if instance and part.pk == instance.pk:
                raise serializers.ValidationError({"kit_parts": "O kit não pode ser peça dele mesmo."})
            if part.is_kit:
                raise serializers.ValidationError({"kit_parts": f"{part.name} é um kit: kit não entra em outro kit."})
            if not part.active:
                raise serializers.ValidationError({"kit_parts": f"{part.name} está inativo."})

    @staticmethod
    def _save_kit(product, lines):
        """Grava as peças e o custo do cadastro (a soma das peças). Vale para as próximas vendas; as antigas guardam o
        que saiu."""
        if lines is not None:
            product.kit_parts.all().delete()
            KitPart.objects.bulk_create([
                KitPart(kit=product, part=line["part"], quantity=line["quantity"], position=position)
                for position, line in enumerate(lines)
            ])
        if product.is_kit:
            fresh = Product.objects.prefetch_related("kit_parts__part__stock").get(pk=product.pk)
            product.cost_price = kit_cost(fresh)
            product.save(update_fields=["cost_price", "updated_at"])
        elif lines is None:
            product.kit_parts.all().delete()

    @transaction.atomic
    def create(self, validated_data):
        profile = validated_data.pop("printing", None)
        kit = validated_data.pop("default_supplies", None)
        parts = validated_data.pop("kit_parts", None)
        source = validated_data.pop("copied_from", None)
        with_images = validated_data.pop("copy_images", False)
        product = Product.objects.create(**validated_data)
        if source and with_images:
            copy_images(source, product)
        Stock.objects.create(product=product)
        if profile:
            self._profile(product, profile)
        if kit:
            set_product_supplies(product=product, lines=kit)
        if product.is_kit:
            self._save_kit(product, parts)
        return product

    def _resolve_lines(self, lines, profile):
        """Linhas prontas para gravar, com o preço do rolo copiado. Linha que já existia mantém o
        preço que tinha, a menos que o dono peça o preço atual (`refresh_price`)."""
        kept = {line.filament_id: line for line in profile.filaments.all()} if profile else {}
        resolved = []
        for position, line in enumerate(lines):
            supply, old = line["filament"], kept.get(line["filament"].pk)
            fresh = old is None or line.get("refresh_price")
            resolved.append(
                {
                    "filament": supply,
                    "grams": line["grams"],
                    "roll_price": supply.roll_price if fresh else old.roll_price,
                    "roll_weight_g": supply.roll_weight_g if fresh else old.roll_weight_g,
                    "position": position,
                }
            )
        return resolved

    @staticmethod
    def _save_components(profile, lines):
        """Grava os componentes da peça (spec 041). Linha que já existia mantém o custo que tinha, a menos
        que o dono peça o custo atual (`refresh_price`); linha nova copia o custo atual do insumo."""
        kept = {line.supply_id: line for line in profile.components.all()}
        profile.components.exclude(supply_id__in=[line["supply"].pk for line in lines]).delete()
        for position, line in enumerate(lines):
            supply, old = line["supply"], kept.get(line["supply"].pk)
            fresh = old is None or line.get("refresh_price")
            PrintingComponent.objects.update_or_create(
                profile=profile,
                supply=supply,
                defaults={
                    "quantity": line["quantity"],
                    "unit_cost": money(supply.unit_cost or 0) if fresh else old.unit_cost,
                    "position": position,
                },
            )

    def _profile(self, product, data):
        components = data.pop("components", None)
        lines = data.pop("filaments", None)
        profile = PrintingProfile.objects.filter(product=product).first()
        resolved = self._resolve_lines(lines, profile) if lines else []
        if resolved:
            grams = sum((line["grams"] for line in resolved), Decimal(0))
            cost = filament_cost((line["grams"], line["roll_price"], line["roll_weight_g"]) for line in resolved)
            # com linhas, o peso da peça é a soma delas; o preço por kg guardado é a média ponderada
            data["weight_g"] = grams
            data["filament_price_kg"] = money(cost / grams * 1000)
        profile, _ = PrintingProfile.objects.update_or_create(product=product, defaults=data)
        if lines is not None:
            profile.filaments.exclude(filament_id__in=[line["filament"].pk for line in resolved]).delete()
            for line in resolved:
                PrintingFilament.objects.update_or_create(
                    profile=profile,
                    filament=line["filament"],
                    defaults={k: line[k] for k in ("grams", "roll_price", "roll_weight_g", "position")},
                )
        if components is not None:
            self._save_components(profile, components)
        product.cost_price, product.sale_price = profile.prices()
        product.save(update_fields=["cost_price", "sale_price", "updated_at"])

    @transaction.atomic
    def update(self, instance, validated_data):
        instance = Product.objects.select_for_update().get(pk=instance.pk)
        profile = validated_data.pop("printing", None)
        kit = validated_data.pop("default_supplies", None)
        parts = validated_data.pop("kit_parts", None)
        validated_data.pop("copy_images", None)
        instance = super().update(instance, validated_data)
        self._save_kit(instance, parts)
        if kit is not None:
            set_product_supplies(product=instance, lines=kit)
        if instance.category.uses_printing_profile:
            self._profile(instance, profile or {})
        else:
            PrintingProfile.objects.filter(product=instance).delete()
        return instance


def copy_images(source, target):
    """Fotos do produto copiado viram arquivos novos do produto novo (spec 070): apagar uma não mexe na outra."""
    from django.core.files.base import ContentFile

    for image in source.images.order_by("position", "created_at", "id"):
        try:
            with image.file.open("rb") as handle:
                content = ContentFile(handle.read())
        except OSError as exc:
            raise serializers.ValidationError(
                {"copy_images": "Uma foto do produto original não foi encontrada. Copie sem as fotos e envie de novo."}
            ) from exc
        extension = image.file.name.rsplit(".", 1)[-1].lower()
        copy = ProductImage(
            product=target, alt_text=image.alt_text, position=image.position, mime_type=image.mime_type,
            width=image.width, height=image.height, size_bytes=image.size_bytes,
        )
        copy.file.save(f"copia.{extension}", content, save=False)
        copy.save()


def sold_in_window(product):
    """Unidades vendidas na janela do ritmo de venda (spec 054), para quando o produto não veio anotado."""
    from datetime import timedelta

    from django.db.models import Sum
    from django.utils import timezone

    from apps.inventory.domain.coverage import WINDOW_DAYS
    from apps.sales.models import SaleItem

    since = timezone.localdate() - timedelta(days=WINDOW_DAYS)
    return SaleItem.objects.filter(
        product=product, sale__status="confirmed", sale__deleted_at__isnull=True, sale__sold_on__gte=since,
    ).aggregate(total=Sum("quantity"))["total"] or 0


def first_image_id(product):
    """Id da primeira foto (ordem do modelo: posição, data); usa o prefetch quando houver."""
    images = list(product.images.all())
    return images[0].pk if images else None


class ProductImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductImage
        fields = ["id", "product", "alt_text", "position", "mime_type", "width", "height", "size_bytes", "created_at"]
        read_only_fields = fields


class ProductImageUploadSerializer(serializers.Serializer):
    product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.all())
    file = serializers.FileField()
    alt_text = serializers.CharField(max_length=200, required=False, allow_blank=True)
    position = serializers.IntegerField(min_value=0, max_value=65535, required=False, default=0)

    def validate_file(self, uploaded):
        if uploaded.size > 10 * 1024 * 1024:
            raise serializers.ValidationError("A imagem deve ter no máximo 10 MB.")
        try:
            with Image.open(uploaded) as image:
                image_format = image.format
                width, height = image.size
                if image_format not in {"JPEG", "PNG", "WEBP"}:
                    raise serializers.ValidationError("Envie uma imagem JPG, PNG ou WebP.")
                if not (1 <= width <= 6000 and 1 <= height <= 6000) or width * height > 25_000_000:
                    raise serializers.ValidationError("A imagem excede o limite de dimensões.")
                image.verify()
        except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError) as exc:
            raise serializers.ValidationError("Arquivo de imagem inválido.") from exc
        finally:
            uploaded.seek(0)
        extension = {"JPEG": "jpg", "PNG": "png", "WEBP": "webp"}[image_format]
        uploaded.name = f"upload.{extension}"
        uploaded.detected_mime_type = Image.MIME[image_format]
        uploaded.detected_size = (width, height)
        return uploaded

    def create(self, validated_data):
        uploaded = validated_data["file"]
        width, height = uploaded.detected_size
        return ProductImage.objects.create(
            product=validated_data["product"],
            file=uploaded,
            alt_text=validated_data.get("alt_text", ""),
            position=validated_data["position"],
            mime_type=uploaded.detected_mime_type,
            width=width,
            height=height,
            size_bytes=uploaded.size,
        )


class ListingDraftSerializer(serializers.ModelSerializer):
    price = serializers.DecimalField(
        max_digits=14, decimal_places=2, min_value=0, required=False, allow_null=True
    )
    image_ids = serializers.PrimaryKeyRelatedField(
        queryset=ProductImage.objects.all(), many=True, required=False, source="images"
    )
    product_name = serializers.CharField(source="product.name", read_only=True)
    product_sku = serializers.CharField(source="product.sku", read_only=True)
    # preenchido quando o rascunho já virou anúncio (spec 012)
    published_item_id = serializers.CharField(source="listing.item_id", read_only=True, allow_null=True)
    pending_changes = serializers.SerializerMethodField()
    # capa: a primeira foto escolhida no rascunho, ou a primeira do produto (spec 052)
    cover_image = serializers.SerializerMethodField()

    @extend_schema_field(serializers.UUIDField(allow_null=True))
    def get_cover_image(self, obj):
        chosen = sorted(obj.ordered_images.all(), key=lambda row: (row.position, row.pk))
        return chosen[0].image_id if chosen else first_image_id(obj.product)

    @extend_schema_field(serializers.BooleanField())
    def get_pending_changes(self, draft):
        """Rascunho publicado e salvo depois do último envio ao anúncio."""
        # o acesso reverso sem vínculo levanta um AttributeError: getattr devolve None
        listing = getattr(draft, "listing", None)
        if not listing:
            return False
        return listing.pushed_at is None or draft.updated_at > listing.pushed_at

    class Meta:
        model = ListingDraft
        fields = [
            "id", "product", "product_name", "product_sku", "channel", "title", "description",
            "price", "brand", "model", "condition", "category_id", "attributes", "image_ids",
            "published_item_id", "pending_changes", "cover_image", "created_at", "updated_at",
        ]
        read_only_fields = ["id", "product_name", "product_sku", "created_at", "updated_at"]

    def validate(self, attrs):
        product = attrs.get("product", getattr(self.instance, "product", None))
        channel = attrs.get("channel", getattr(self.instance, "channel", None))
        if not self.instance and ListingDraft.objects.filter(product=product, channel=channel).exists():
            raise serializers.ValidationError({"channel": "Já existe um rascunho deste produto neste canal."})
        if self.instance and ("product" in attrs and product != self.instance.product or
                              "channel" in attrs and attrs["channel"] != self.instance.channel):
            raise serializers.ValidationError("Produto e canal não podem ser alterados neste rascunho.")
        images = attrs.get("images")
        if images is not None:
            if len(images) > 30:
                raise serializers.ValidationError({"image_ids": "Escolha no máximo 30 fotos por rascunho."})
            if len(images) != len({image.pk for image in images}):
                raise serializers.ValidationError({"image_ids": "Não repita a mesma foto."})
            if any(image.product_id != product.pk for image in images):
                raise serializers.ValidationError({"image_ids": "Use apenas fotos deste produto."})
        if "attributes" in attrs and not isinstance(attrs["attributes"], dict):
            raise serializers.ValidationError({"attributes": "Informe um objeto de atributos."})
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        images = validated_data.pop("images", [])
        try:
            draft = ListingDraft.objects.create(**validated_data)
        except IntegrityError as exc:
            raise serializers.ValidationError({"channel": "Já existe um rascunho deste produto neste canal."}) from exc
        self._replace_images(draft, images)
        return draft

    @transaction.atomic
    def update(self, instance, validated_data):
        instance = ListingDraft.objects.select_for_update().get(pk=instance.pk)
        images = validated_data.pop("images", None)
        instance = super().update(instance, validated_data)
        if images is not None:
            self._replace_images(instance, images)
        return instance

    @staticmethod
    def _replace_images(draft, images):
        draft.ordered_images.all().delete()
        ListingDraftImage.objects.bulk_create([
            ListingDraftImage(draft=draft, image=image, position=position)
            for position, image in enumerate(images)
        ])

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["image_ids"] = list(instance.ordered_images.values_list("image_id", flat=True))
        return data
