"""Apaga números do fabricante que só existiram por uma leitura desfeita (075-C5): eram engano, não unidades."""

from django.db import migrations


def apagar(apps, schema_editor):
    SerialUnit = apps.get_model("inventory", "SerialUnit")
    SaleSerial = apps.get_model("inventory", "SaleSerial")
    SerialEvent = apps.get_model("inventory", "SerialEvent")
    for unit in SerialUnit.objects.filter(source="manufacturer", status="available"):
        if SaleSerial.objects.filter(unit=unit, removed_at__isnull=True).exists():
            continue
        if SerialEvent.objects.filter(unit=unit).exclude(kind__in=["sale", "unlinked"]).exists():
            continue
        SerialEvent.objects.filter(unit=unit).delete()
        SaleSerial.objects.filter(unit=unit).delete()
        unit.delete()


class Migration(migrations.Migration):
    dependencies = [("inventory", "0005_numeros_de_serie")]

    operations = [migrations.RunPython(apagar, migrations.RunPython.noop)]
