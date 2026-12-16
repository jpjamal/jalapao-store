"""Spec 062 — insumo que se usa até acabar: opção na categoria e marca no movimento.

Liga a opção em "Material de consumo" (spec 060). Desfazer só remove as colunas."""

from django.db import migrations, models


def ligar_em_material_de_consumo(apps, schema_editor):
    apps.get_model("supplies", "SupplyCategory").objects.filter(
        name__iexact="Material de consumo", is_filament=False
    ).update(used_until_empty=True)


class Migration(migrations.Migration):
    dependencies = [("supplies", "0010_material_de_consumo")]

    operations = [
        migrations.AddField("supplycategory", "used_until_empty", models.BooleanField(default=False)),
        migrations.AddField("supplymovement", "finished", models.BooleanField(default=False)),
        migrations.RunPython(ligar_em_material_de_consumo, migrations.RunPython.noop),
    ]
