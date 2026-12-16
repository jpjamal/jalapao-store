"""Dia em que o dinheiro do pedido entrou (spec 067), tirado do lançamento de recebimento no Caixa."""

from django.db import migrations, models
from django.utils import timezone


def fill(apps, schema_editor):
    Sale = apps.get_model("sales", "Sale")
    CashEntry = apps.get_model("finance", "CashEntry")
    days = dict(CashEntry.objects.filter(
        sale__isnull=False, description="Recebimento de venda"
    ).order_by("created_at").values_list("sale_id", "occurred_on"))
    for sale in Sale.objects.filter(received_at__isnull=False).only("id", "received_at").iterator():
        day = days.get(sale.pk) or timezone.localdate(sale.received_at)
        # sem `updated_at`: o pedido não mudou
        Sale.objects.filter(pk=sale.pk).update(received_on=day)


class Migration(migrations.Migration):
    dependencies = [
        ("sales", "0009_recarga_de_ads_retida"),
        ("finance", "0006_remove_cashentry_cash_sale_direction_unique_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="sale", name="received_on", field=models.DateField(blank=True, db_index=True, null=True),
        ),
        migrations.RunPython(fill, migrations.RunPython.noop, elidable=True),
    ]
