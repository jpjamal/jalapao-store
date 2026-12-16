"""Spec 062 — insumo usado até acabar: "Acabou", aviso de comprar e duração média."""

import uuid
from datetime import date, datetime, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.db import connection
from django.test import SimpleTestCase, TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient

from apps.finance.models import CashEntry
from apps.supplies.domain.duration import average_days
from apps.supplies.models import Supply, SupplyCategory, SupplyMovement
from apps.supplies.services import adjust_supply_stock, create_supply_receipt

D = date(2026, 1, 1)


def dia(n):
    return D + timedelta(days=n)


class DuracaoTests(SimpleTestCase):
    def test_062_C5_sem_nenhuma_acabada_nao_ha_media(self):
        self.assertIsNone(average_days([]))
        self.assertIsNone(average_days([(dia(0), dia(0), 2, 2, False)]))

    def test_062_C5_a_segunda_comeca_quando_a_primeira_acaba(self):
        # 40 dias a primeira, 20 a segunda
        self.assertEqual(
            average_days([(dia(0), dia(0), 2, 2, False), (dia(40), None, -1, 1, True), (dia(60), None, -1, 0, True)]), 30
        )

    def test_062_C5_o_tempo_sem_saldo_nao_conta(self):
        self.assertEqual(
            average_days([
                (dia(0), dia(0), 1, 1, False), (dia(10), None, -1, 0, True),
                (dia(50), dia(50), 1, 1, False), (dia(60), None, -1, 0, True),
            ]),
            10,
        )

    def test_062_C5_compra_lancada_depois_vale_pelo_dia_da_compra(self):
        self.assertEqual(average_days([(dia(9), dia(0), 1, 1, False), (dia(10), None, -1, 0, True)]), 10)
        # mas nunca antes do último "Acabou"
        self.assertEqual(
            average_days([
                (dia(0), dia(0), 1, 1, False), (dia(10), None, -1, 0, True),
                (dia(12), dia(2), 1, 1, False), (dia(20), None, -1, 0, True),
            ]),
            10,
        )

    def test_062_C5_compra_com_saldo_nao_reinicia(self):
        self.assertEqual(
            average_days([(dia(0), dia(0), 1, 1, False), (dia(5), dia(5), 3, 4, False), (dia(30), None, -1, 3, True)]), 30
        )

    def test_062_C5_ajuste_que_zera_interrompe(self):
        self.assertIsNone(average_days([(dia(0), dia(0), 1, 1, False), (dia(5), None, -1, 0, False)]))

    def test_062_C5_mesmo_dia_conta_um(self):
        self.assertEqual(average_days([(dia(0), dia(0), 1, 1, False), (dia(0), None, -1, 0, True)]), 1)


class AcabouTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_superuser("dono062")
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.fita = Supply.objects.get(name="Fita dupla face")

    def entrar(self, n, supply=None):
        adjust_supply_stock(supply_id=(supply or self.fita).id, delta=n, reason="Contagem", actor=self.user)

    def acabou(self, esperado, supply=None, client=None):
        return (client or self.client).post(
            "/api/v1/supply-movements/finish/",
            {"supply": str((supply or self.fita).id), "expected_quantity": esperado}, format="json",
        )

    def ver(self, supply=None):
        return self.client.get(f"/api/v1/supplies/{(supply or self.fita).id}/").json()

    def test_062_C1_so_material_de_consumo_sai_ligada(self):
        ligadas = SupplyCategory.objects.filter(used_until_empty=True).values_list("name", flat=True)
        self.assertEqual(list(ligadas), ["Material de consumo"])

    def test_062_C1_filamento_nao_aceita(self):
        r = self.client.post(
            "/api/v1/supply-categories/", {"name": "Resina", "is_filament": True, "used_until_empty": True},
            format="json",
        )
        self.assertEqual(r.status_code, 400)
        self.assertIn("used_until_empty", str(r.json()))
        filamento = SupplyCategory.objects.filter(is_filament=True).first()
        r = self.client.patch(
            f"/api/v1/supply-categories/{filamento.id}/", {"used_until_empty": True}, format="json"
        )
        self.assertEqual(r.status_code, 400)

    def test_062_C2_tira_um_sem_mexer_no_caixa(self):
        self.entrar(3)
        caixa = CashEntry.objects.count()
        r = self.acabou(3)
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(
            (r.json()["delta"], r.json()["balance_after"], r.json()["reason"], r.json()["finished"]),
            (-1, 2, "Acabou", True),
        )
        self.assertEqual(self.ver()["quantity"], 2)
        self.assertEqual(CashEntry.objects.count(), caixa)

    def test_062_C3_clique_repetido_nao_tira_dois(self):
        self.entrar(3)
        self.assertEqual(self.acabou(3).status_code, 201)
        self.assertEqual(self.acabou(3).status_code, 400)
        self.assertEqual(self.ver()["quantity"], 2)

    def test_062_C3_sem_saldo_ou_sem_a_opcao_e_recusado(self):
        self.assertEqual(self.acabou(0).status_code, 400)
        caixa = Supply.objects.create(category=SupplyCategory.objects.get(name="Embalagens"), name="Caixa 062")
        self.entrar(2, caixa)
        self.assertEqual(self.acabou(2, caixa).status_code, 400)
        self.assertEqual(SupplyMovement.objects.filter(finished=True).count(), 0)

    def test_062_C3_precisa_de_permissao(self):
        self.entrar(1)
        self.assertEqual(self.acabou(1, client=APIClient()).status_code, 401)
        comum = get_user_model().objects.create_user("comum062")
        comum.user_permissions.add(Permission.objects.get(codename="view_supplymovement"))
        client = APIClient()
        client.force_authenticate(comum)
        self.assertEqual(self.acabou(1, client=client).status_code, 403)
        self.assertEqual(self.ver()["quantity"], 1)

    def test_062_C4_aviso_de_comprar(self):
        self.assertFalse(self.ver()["needs_purchase"])  # nunca teve movimento
        self.entrar(1)
        self.assertFalse(self.ver()["needs_purchase"])
        self.acabou(1)
        self.assertTrue(self.ver()["needs_purchase"])
        Supply.objects.filter(pk=self.fita.pk).update(active=False)
        self.assertFalse(self.ver()["needs_purchase"])

    def test_062_C5_media_com_a_data_da_compra(self):
        compra = create_supply_receipt(
            data=dict(idempotency_key=uuid.uuid4(), supply_id=self.fita.id, quantity=1, unit_cost=Decimal("9.90"),
                      occurred_on=dia(0)),
            actor=self.user,
        )
        SupplyMovement.objects.filter(receipt=compra).update(
            created_at=timezone.make_aware(datetime(2026, 1, 3, 12))
        )
        self.acabou(1)
        SupplyMovement.objects.filter(finished=True).update(created_at=timezone.make_aware(datetime(2026, 2, 10, 12)))
        self.assertEqual(self.ver()["average_duration_days"], 40)

    def test_062_C6_lista_sem_consulta_por_insumo(self):
        def consultas():
            with CaptureQueriesContext(connection) as ctx:
                self.assertEqual(self.client.get("/api/v1/supplies/").status_code, 200)
            return len(ctx)

        self.entrar(2)
        antes = consultas()
        for nome in ("Fita durex", "Cola quente", "Super Bonder"):
            self.entrar(2, Supply.objects.get(name=nome))
        self.assertEqual(consultas(), antes)
