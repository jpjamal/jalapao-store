"""Spec 056-C1: o lucro da venda dividido entre os itens."""

from decimal import Decimal as D

from django.test import SimpleTestCase

from apps.sales.domain.allocation import allocate_profit


class RateioTests(SimpleTestCase):
    def test_056_C1_um_item_leva_o_lucro_da_venda(self):
        # item 59,42 − custo 23,68 = 35,74; a venda pagou 1,34 de embalagem: 34,40
        self.assertEqual(allocate_profit([(D("59.42"), D("23.68"))], D("34.40")), [D("34.40")])

    def test_056_C1_varios_itens_dividem_pelo_valor(self):
        # itens: 100 (custo 40) e 50 (custo 30); lucro dos itens 80; a venda teve 15 de taxa e frete: 65
        # custos da venda 15: 10 para o de 100, 5 para o de 50
        self.assertEqual(
            allocate_profit([(D("100"), D("40")), (D("50"), D("30"))], D("65")), [D("50.00"), D("15.00")]
        )

    def test_056_C1_soma_fecha_com_a_venda_no_centavo(self):
        lines = [(D("10"), D("2")), (D("10"), D("2")), (D("10"), D("2"))]
        partes = allocate_profit(lines, D("23.00"))  # custos da venda 1,00 em três: 0,33 + 0,33 + 0,34
        self.assertEqual(partes, [D("7.67"), D("7.67"), D("7.66")])
        self.assertEqual(sum(partes), D("23.00"))

    def test_056_C1_itens_sem_valor_dividem_em_partes_iguais(self):
        self.assertEqual(allocate_profit([(D("0"), D("5")), (D("0"), D("5"))], D("-12")), [D("-6.00"), D("-6.00")])

    def test_sem_itens(self):
        self.assertEqual(allocate_profit([], D("10")), [])
