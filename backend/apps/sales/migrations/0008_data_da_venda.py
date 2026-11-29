"""Spec 042: a venda ganha data própria (`sold_on`). As vendas existentes ficam com o dia em que foram
registradas, no fuso da loja."""

import django.utils.timezone
from django.db import migrations, models
from django.utils import timezone


def dia_do_registro(apps, schema_editor):
    Sale = apps.get_model("sales", "Sale")
    for sale in Sale.objects.only("id", "created_at").iterator():
        Sale.objects.filter(pk=sale.pk).update(sold_on=timezone.localdate(sale.created_at))


class Migration(migrations.Migration):

    dependencies = [
        ("sales", "0007_custo_dos_insumos_na_venda"),
    ]

    operations = [
        migrations.AddField(
            model_name="sale",
            name="sold_on",
            field=models.DateField(db_index=True, default=django.utils.timezone.localdate),
        ),
        migrations.RunPython(dia_do_registro, migrations.RunPython.noop),
        migrations.AlterModelOptions(
            name="sale",
            options={"ordering": ["-sold_on", "-created_at", "-id"]},
        ),
    ]
