"""Spec 060 — categoria "Material de consumo": fitas e colas como despesa do mês.

Fita e cola não se medem por produto, então a compra paga entra como despesa no Resultado do negócio, como os
anúncios. Cria a categoria (conta como despesa) com quatro insumos e desativa "Colas e fitas" se ela estiver
vazia. Reaproveita categoria e insumo que já existam com o mesmo nome (sem diferenciar maiúsculas), então rodar
de novo não duplica. Desfazer não apaga nada: os insumos podem já ter compras.
Os nomes ficam escritos aqui de propósito: migração não depende do código do app.
"""

from django.db import migrations

CATEGORIA = "Material de consumo"
ANTIGA = "Colas e fitas"
AVISO = (
    "Despesa do mês (spec 060): lance a compra e pague; não use em venda, embalagem padrão nem peça, "
    "senão o custo conta duas vezes."
)
INSUMOS = [
    ("Fita durex", "rolo"),
    ("Fita dupla face", "rolo"),
    ("Cola quente", "bastão"),
    ("Super Bonder", "tubo"),
]


def criar_material_de_consumo(apps, schema_editor):
    SupplyCategory = apps.get_model("supplies", "SupplyCategory")
    Supply = apps.get_model("supplies", "Supply")
    SupplyStock = apps.get_model("supplies", "SupplyStock")

    categoria = SupplyCategory.objects.filter(name__iexact=CATEGORIA).first()
    if categoria is None:
        categoria = SupplyCategory.objects.create(name=CATEGORIA, is_filament=False, counts_as_expense=True)
    else:
        categoria.counts_as_expense = True
        categoria.active = True
        categoria.save(update_fields=["counts_as_expense", "active", "updated_at"])

    for nome, unidade in INSUMOS:
        insumo = Supply.objects.filter(category=categoria, name__iexact=nome).first()
        if insumo is None:
            insumo = Supply.objects.create(category=categoria, name=nome, unit=unidade, notes=AVISO)
        SupplyStock.objects.get_or_create(supply=insumo)

    antiga = SupplyCategory.objects.filter(name__iexact=ANTIGA).first()
    if antiga is not None and not Supply.objects.filter(category=antiga).exists():
        antiga.active = False
        antiga.save(update_fields=["active", "updated_at"])


class Migration(migrations.Migration):
    dependencies = [("supplies", "0009_filamento_em_gramas")]

    operations = [migrations.RunPython(criar_material_de_consumo, migrations.RunPython.noop)]
