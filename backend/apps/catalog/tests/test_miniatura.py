"""Spec 052-C7 — miniatura da foto na lista de Produtos e Anúncios."""

from io import BytesIO
from tempfile import TemporaryDirectory

from django.contrib.auth import get_user_model
from django.core.files.storage import default_storage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework.test import APIClient

from apps.catalog.models import Product, ProductImage


def png(width, height, color="#c8670f"):
    data = BytesIO()
    Image.new("RGB", (width, height), color).save(data, format="PNG")
    return SimpleUploadedFile("foto.png", data.getvalue(), content_type="image/png")


class MiniaturaTests(TestCase):
    def setUp(self):
        self.enterContext(override_settings(MEDIA_ROOT=self.enterContext(TemporaryDirectory())))
        self.user = get_user_model().objects.create_superuser("miniatura-052")
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.product = Product.objects.create(name="Luminária 052")

    def upload(self, width=800, height=400, position=0):
        response = self.client.post(
            "/api/v1/product-images/",
            {"product": str(self.product.pk), "file": png(width, height), "position": position},
            format="multipart",
        )
        self.assertEqual(response.status_code, 201, response.content)
        return response.json()["id"]

    def thumb(self, image_id):
        response = self.client.get(f"/api/v1/product-images/{image_id}/content/?thumb=1")
        if response.status_code == 200:  # lê e fecha o arquivo (no Windows, arquivo aberto não se apaga)
            # fecha só os arquivos: response.close() dispara o fim de requisição e o Django fecha a conexão do banco
            closers = list(response._resource_closers)
            response.body = b"".join(response.streaming_content)
            for close in closers:
                close()
        return response

    def test_052_C7_miniatura_tem_no_maximo_96_px_e_e_jpeg(self):
        image_id = self.upload(800, 400)
        response = self.thumb(image_id)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "image/jpeg")
        with Image.open(BytesIO(response.body)) as image:
            self.assertEqual(image.format, "JPEG")
            self.assertEqual(max(image.size), 96)
            self.assertEqual(image.size, (96, 48))  # mantém a proporção

    def test_052_C7_miniatura_gerada_uma_vez_e_reaproveitada(self):
        image_id = self.upload()
        self.thumb(image_id)
        name = ProductImage.objects.get(pk=image_id).file.name
        thumbs = [n for n in default_storage.listdir(name.rsplit("/", 1)[0])[1] if "_thumb" in n]
        self.assertEqual(len(thumbs), 1)
        self.thumb(image_id)
        self.assertEqual(
            len([n for n in default_storage.listdir(name.rsplit("/", 1)[0])[1] if "_thumb" in n]), 1
        )

    def test_052_C7_foto_pequena_nao_e_aumentada(self):
        image_id = self.upload(40, 30)
        with Image.open(BytesIO(self.thumb(image_id).body)) as image:
            self.assertEqual(image.size, (40, 30))

    def test_052_C7_miniatura_exige_login(self):
        image_id = self.upload()
        self.client.force_authenticate(None)
        self.assertEqual(self.thumb(image_id).status_code, 401)

    def test_052_C7_apagar_a_foto_apaga_a_miniatura(self):
        image_id = self.upload()
        self.thumb(image_id)
        folder = ProductImage.objects.get(pk=image_id).file.name.rsplit("/", 1)[0]
        self.assertEqual(self.client.delete(f"/api/v1/product-images/{image_id}/").status_code, 204)
        self.assertEqual(default_storage.listdir(folder)[1], [])

    def test_052_C7_lista_de_produtos_traz_a_primeira_foto(self):
        self.assertIsNone(self.client.get(f"/api/v1/products/{self.product.pk}/").json()["cover_image"])
        segunda = self.upload(position=1)
        primeira = self.upload(position=0)
        row = next(r for r in self.client.get("/api/v1/products/").json()["results"] if r["id"] == str(self.product.pk))
        self.assertEqual(row["cover_image"], primeira)
        self.assertNotEqual(row["cover_image"], segunda)

    def test_052_C7_rascunho_traz_a_capa(self):
        image_id = self.upload()
        draft = self.client.post(
            "/api/v1/listing-drafts/",
            {"product": str(self.product.pk), "channel": "mercado_livre"},
            format="json",
        )
        self.assertEqual(draft.status_code, 201, draft.content)
        # sem foto escolhida no rascunho, a capa é a primeira foto do produto
        self.assertEqual(draft.json()["cover_image"], image_id)
