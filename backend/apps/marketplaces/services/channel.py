"""Regras da loja para o canal (spec 063): data inicial, recarga automática e a categoria das recargas no Caixa."""

from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import Min

from apps.finance.models import CashCategory
from apps.marketplaces.domain.records import GENERAL
from apps.marketplaces.domain.text import plain
from apps.marketplaces.models import CHANNELS, AdsReport, ChannelSettings
from apps.sales.models import Sale

SHOPEE = "shopee"


def settings_for(channel, *, lock=False) -> ChannelSettings:
    """Com `lock`, trava a linha do canal: duas importações ao mesmo tempo entram em fila."""
    if channel not in dict(CHANNELS):
        raise ValidationError({"channel": "Marketplace desconhecido."})
    found, _ = ChannelSettings.objects.get_or_create(channel=channel)
    return ChannelSettings.objects.select_for_update().get(pk=found.pk) if lock else found


def ensure_start(config, fallback):
    """Fixa a data inicial na primeira importação: a da primeira venda do canal cadastrada ou, sem nenhuma, a do
    primeiro dado do arquivo."""
    if config.counting_from is None:
        sales = Sale.objects.filter(channel=config.channel, status="confirmed", deleted_at__isnull=True)
        config.counting_from = sales.aggregate(day=Min("sold_on"))["day"] or fallback
        config.save(update_fields=["counting_from", "updated_at"])
    return config.counting_from


def suggested_ads_category(channel):
    """Categoria do Caixa que parece ser a das recargas, para a tela sugerir: o nome fala em Ads e no canal."""
    words = plain(dict(CHANNELS)[channel]).split()
    for category in CashCategory.objects.filter(system_key__isnull=True, active=True).exclude(direction="in"):
        name = plain(category.name)
        if "ads" in name.split() and all(word in name for word in words):
            return category
    return None


@transaction.atomic
def update_settings(*, channel, data):
    """A categoria escolhida deixa de contar no Resultado do negócio: a despesa passa a ser o gasto importado. Ao
    tirar a escolha, ela volta a ser como era."""
    config = settings_for(channel, lock=True)
    if "ads_percent" in data:
        config.ads_percent = data["ads_percent"]
    if "ads_category" in data:
        chosen = data["ads_category"]
        if chosen and (chosen.system_key or chosen.direction == "in"):
            raise ValidationError({"ads_category": "Escolha uma categoria de saída criada por você."})
        if chosen and ChannelSettings.objects.filter(ads_category=chosen).exclude(pk=config.pk).exists():
            raise ValidationError({"ads_category": "Esta categoria já é usada por outro marketplace."})
        new_id = chosen.pk if chosen else None
        if config.ads_category_id != new_id:
            if chosen and not AdsReport.objects.filter(
                channel=channel, kind=GENERAL, replaced_by__isnull=True
            ).exists():
                raise ValidationError({"ads_category": (
                    "Importe antes um relatório Dados Gerais de Anúncios. Sem ele, o gasto com Ads ficaria zerado no "
                    "Resultado do negócio."
                )})
            CashCategory.objects.filter(pk=config.ads_category_id).update(counts_in_result=config.ads_category_counted)
            config.ads_category_counted = chosen.counts_in_result if chosen else True
            CashCategory.objects.filter(pk=new_id).update(counts_in_result=False)
            config.ads_category = chosen
    config.save(update_fields=["ads_percent", "ads_category", "ads_category_counted", "updated_at"])
    return config
