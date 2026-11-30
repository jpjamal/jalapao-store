"""Miniatura da foto do produto para as listas (spec 052-C7).

Gerada uma vez, na primeira vez que alguém pede, e guardada no mesmo armazenamento da foto (disco ou SILO), ao lado
da original: `products/<id>/<nome>_thumb.jpg`. As fotos originais têm até 10 MB e não servem para lista."""

from io import BytesIO

from django.core.files.base import ContentFile
from PIL import Image, ImageOps

THUMB_SIZE = 96
THUMB_QUALITY = 82


def thumb_name(file_name: str) -> str:
    base = file_name.rsplit(".", 1)[0]
    return f"{base}_thumb.jpg"


def render_thumb(handle) -> bytes:
    """JPEG com no máximo 96 px de lado, mesma proporção; foto menor não é aumentada."""
    with Image.open(handle) as image:
        image = ImageOps.exif_transpose(image)
        image.thumbnail((THUMB_SIZE, THUMB_SIZE))
        if image.mode != "RGB":
            fundo = Image.new("RGB", image.size, "#ffffff")
            rgba = image.convert("RGBA")
            fundo.paste(rgba, mask=rgba.getchannel("A"))
            image = fundo
        out = BytesIO()
        image.save(out, format="JPEG", quality=THUMB_QUALITY, optimize=True)
        return out.getvalue()


def ensure_thumb(image) -> str:
    """Nome da miniatura no armazenamento, gerando na primeira vez."""
    storage = image.file.storage
    name = thumb_name(image.file.name)
    if not storage.exists(name):
        with image.file.open("rb") as handle:
            content = render_thumb(handle)
        saved = storage.save(name, ContentFile(content))
        if saved != name:  # outra requisição gerou ao mesmo tempo: fica a primeira
            storage.delete(saved)
    return name


def delete_thumb(file_name: str, storage) -> None:
    name = thumb_name(file_name)
    if storage.exists(name):
        storage.delete(name)
