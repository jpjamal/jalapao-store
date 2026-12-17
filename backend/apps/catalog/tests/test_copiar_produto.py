"""Spec 070 — copiar produto para criar outra cor ou modelo."""

from decimal import Decimal
from io import BytesIO
from tempfile import TemporaryDirectory

from django.contrib.auth import get_user_model
from django.core.files.storage import default_storage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework.test import APIClient

from apps.catalog.models import Product, ProductImage
from apps.inventory.models import Stock
from apps.inventory.services import adjust_stock
from apps.supplies.models import Supply, SupplyCategory


def png():
    data = BytesIO()
    Image.new("RGB", (40, 30), "#c8670f").save(data, format="PNG")
    return SimpleUploadedFile("foto.png", data.getvalue(), content_type="image/png")


class CopiarProdutoTests(TestCase):
    def setUp(self):
        self.enterContext(override_settings(MEDIA_ROOT=self.enterContext(TemporaryDirectory())))
        self.user = get_user_model().objects.create_superuser("copiar-070")
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.box = Supply.objects.create(category=SupplyCategory.objects.get(name="Embalagens"), name="Caixa P")
        response = self.client.post("/api/v1/products/", {
            "name": "Porta escova lego vermelho", "brand": "Jalapão", "model": "Lego", "weight_g": "120",
            "description": "Porta escova de dente", "cost_price": "9.50", "sale_price": "39.90",
            "gtin": "7891234567895", "default_supplies": [{"supply": str(self.box.id), "quantity": 1}],
        }, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.source = Product.objects.get(pk=response.data["id"])
        image = self.client.post("/api/v1/product-images/",
                                 {"product": str(self.source.pk), "file": png()}, format="multipart")
        self.assertEqual(image.status_code, 201, image.content)
        adjust_stock(product_id=self.source.id, delta=4, reason="Produção", actor=self.user, unit_cost=Decimal("9.5"))

    def copy(self, name="Porta escova lego amarelo", **extra):
        detail = self.client.get(f"/api/v1/products/{self.source.id}/").data
        body = {key: detail[key] for key in ("brand", "model", "weight_g", "description", "cost_price", "sale_price",
                                             "category")}
        body["default_supplies"] = [{"supply": s["supply"], "quantity": s["quantity"]} for s in detail["default_supplies"]]
        return self.client.post("/api/v1/products/", {**body, "name": name, "copied_from": str(self.source.id), **extra},
                                format="json")

    def test_c1_copia_tem_sku_novo_estoque_zero_sem_codigo_de_barras(self):
        response = self.copy(copy_images=True)
        self.assertEqual(response.status_code, 201, response.data)
        new = Product.objects.get(pk=response.data["id"])
        self.assertNotEqual(new.sku, self.source.sku)
        self.assertTrue(new.sku.startswith("SKU-"))
        self.assertIsNone(new.gtin)
        self.assertEqual(Stock.objects.get(product=new).quantity, 0)
        self.assertEqual((new.brand, new.model, new.sale_price), ("Jalapão", "Lego", Decimal("39.90")))
        self.assertEqual(list(new.default_supplies.values_list("supply_id", "quantity")), [(self.box.id, 1)])
        self.assertNotIn("copied_from", response.data)

    def test_c2_nome_igual_ao_original_e_recusado(self):
        response = self.copy(name="  porta escova LEGO vermelho ")
        self.assertEqual(response.status_code, 400)
        self.assertIn("Troque o nome", str(response.data["errors"]["name"]))

    def test_c3_fotos_viram_arquivos_novos(self):
        response = self.copy(copy_images=True)
        new = Product.objects.get(pk=response.data["id"])
        original, copy = self.source.images.get(), new.images.get()
        self.assertNotEqual(original.file.name, copy.file.name)
        self.assertEqual((copy.width, copy.height, copy.mime_type), (40, 30, "image/png"))
        deleted = self.client.delete(f"/api/v1/product-images/{copy.id}/")
        self.assertIn(deleted.status_code, (204, 200))
        self.assertTrue(default_storage.exists(original.file.name))

    def test_c3_sem_a_opcao_nao_copia_fotos(self):
        response = self.copy()
        self.assertFalse(ProductImage.objects.filter(product_id=response.data["id"]).exists())

    def test_foto_original_sumida_avisa_sem_criar_nada(self):
        default_storage.delete(self.source.images.get().file.name)
        response = self.copy(copy_images=True)
        self.assertEqual(response.status_code, 400)
        self.assertIn("foto do produto original", str(response.data))
        self.assertFalse(Product.objects.filter(name="Porta escova lego amarelo").exists())

    def test_c4_original_fica_igual(self):
        before = self.client.get(f"/api/v1/products/{self.source.id}/").data
        self.copy(copy_images=True)
        after = self.client.get(f"/api/v1/products/{self.source.id}/").data
        self.assertEqual(before, after)
        self.assertEqual(self.source.images.count(), 1)

    def test_copia_so_na_criacao(self):
        response = self.client.patch(f"/api/v1/products/{self.source.id}/",
                                     {"copied_from": str(self.source.id)}, format="json")
        self.assertEqual(response.status_code, 400)
