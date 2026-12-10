import uuid

from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase

from apps.finance.models import CashCategory, CashEntry
from apps.supplies.models import SupplyCategory, SupplyReceipt


class CashCategoriesMigrationTests(TransactionTestCase):
    def test_existing_entries_are_classified_by_origin_and_manual_ones_wait(self):
        executor = MigrationExecutor(connection)
        latest = executor.loader.graph.leaf_nodes()
        # A migração 0006 de finance depende da 0005 de sales. As duas precisam voltar juntas
        # para que o modelo histórico e a tabela física de Sale tenham as mesmas colunas.
        before = [("finance", "0004_estoque_compras_insumos"), ("sales", "0004_pedidos_de_marketplace")]
        executor.migrate(before)
        try:
            old = executor.loader.project_state(before).apps
            user = old.get_model("accounts", "User").objects.create(username="historical-cash")
            sale = old.get_model("sales", "Sale").objects.create(
                channel="direct", idempotency_key=uuid.uuid4(), request_hash="h", gross=20, cost_total=8,
                net=20, profit=12, actor=user,
            )
            Entry = old.get_model("finance", "CashEntry")
            common = dict(description="Antigo", occurred_on="2026-09-01", actor=user)
            Entry.objects.create(direction="out", amount=10, **common)  # manual
            Entry.objects.create(direction="in", amount=5, **common)  # manual
            Entry.objects.create(direction="in", amount=20, sale=sale, **common)  # recebimento de venda
            Entry.objects.create(direction="out", amount=20, sale=sale, **common)  # estorno de venda
        finally:
            MigrationExecutor(connection).migrate(latest)
        by_amount = {}
        for entry in CashEntry.objects.select_related("category"):
            by_amount.setdefault((entry.direction, entry.category.name), 0)
            by_amount[(entry.direction, entry.category.name)] += 1
        self.assertEqual(
            by_amount,
            {
                ("out", "A classificar"): 1,
                ("in", "A classificar"): 1,
                ("in", "Venda recebida"): 1,
                ("out", "Estorno de venda"): 1,
            },
        )
        unclassified = CashCategory.objects.get(system_key="unclassified")
        self.assertFalse(unclassified.counts_in_result)
        # as iniciais do dono: Energia não conta (a energia estimada já está no custo da peça), imposto conta
        self.assertFalse(CashCategory.objects.get(name="Energia").counts_in_result)
        self.assertTrue(CashCategory.objects.get(name="Impostos e taxas").counts_in_result)
        self.assertFalse(CashCategory.objects.get(name="Retirada do dono").counts_in_result)
        correction = CashCategory.objects.get(system_key="sale_adjustment")
        self.assertEqual((correction.direction, correction.counts_in_result), ("both", False))
        self.assertEqual(CashCategory.objects.filter(system_key__isnull=False).count(), 8)


class SupplyExpenseOptionMigrationTests(TransactionTestCase):
    def test_option_is_off_only_where_the_cost_is_already_in_the_piece(self):
        executor = MigrationExecutor(connection)
        latest = executor.loader.graph.leaf_nodes()
        before = [("supplies", "0003_insumos_na_venda")]
        executor.migrate(before)
        try:
            old = executor.loader.project_state(before).apps
            Category = old.get_model("supplies", "SupplyCategory")
            for name in ["Filamentos", "Acabamento", "Colas e fitas", "Embalagens", "Etiquetas e papelaria", "Outra do dono"]:
                Category.objects.create(name=name)
        finally:
            MigrationExecutor(connection).migrate(latest)
        flags = dict(SupplyCategory.objects.values_list("name", "counts_as_expense"))
        self.assertEqual(
            flags,
            {
                "Filamentos": False,
                "Acabamento": False,
                "Colas e fitas": False,
                # desligada pela spec 040: o custo da embalagem entra em cada venda
                "Embalagens": False,
                "Etiquetas e papelaria": True,
                "Outra do dono": True,
                # criada pela spec 041: o custo do LED e do parafuso entra no custo da peça
                "Componentes": False,
                # criada pela spec 060: fitas e colas são despesa do mês
                "Material de consumo": True,
            },
        )


class SupplyExpenseSnapshotMigrationTests(TransactionTestCase):
    def test_existing_receipts_copy_the_current_category_rule(self):
        executor = MigrationExecutor(connection)
        latest = executor.loader.graph.leaf_nodes()
        before = [("supplies", "0004_despesa_por_categoria")]
        executor.migrate(before)
        try:
            old = executor.loader.project_state(before).apps
            User = old.get_model("accounts", "User")
            Category = old.get_model("supplies", "SupplyCategory")
            Supply = old.get_model("supplies", "Supply")
            Receipt = old.get_model("supplies", "SupplyReceipt")
            user = User.objects.create(username="historical-supply-expense")
            counted = Category.objects.create(name="Conta no histórico", counts_as_expense=True)
            free = Category.objects.create(name="Fora do histórico", counts_as_expense=False)
            for category, name in [(counted, "Caixa histórica"), (free, "Verniz histórico")]:
                supply = Supply.objects.create(category=category, name=name)
                Receipt.objects.create(
                    supply=supply,
                    supply_name=name,
                    quantity=1,
                    unit_cost=10,
                    total=10,
                    occurred_on="2026-10-01",
                    idempotency_key=uuid.uuid4(),
                    request_hash="historical",
                    actor=user,
                )
        finally:
            MigrationExecutor(connection).migrate(latest)

        snapshots = dict(SupplyReceipt.objects.values_list("supply_name", "counts_as_expense_snapshot"))
        self.assertEqual(snapshots, {"Caixa histórica": True, "Verniz histórico": False})
