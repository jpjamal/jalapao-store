"""Arquivos sintéticos no formato da Shopee e a loja de teste da spec 063. Nenhum dado aqui é de pedido real."""

import csv
import io
from datetime import date, datetime, timezone as dt_timezone
from decimal import Decimal
from unittest.mock import patch

import openpyxl
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework.test import APIClient

from apps.catalog.models import Product
from apps.finance.models import CashEntry
from apps.inventory.models import Movement, Stock
from apps.inventory.services import adjust_stock
from apps.sales.models import Sale
from apps.sales.services import create_sale, receive_sale

HOJE = datetime(2026, 12, 16, 15, 0, tzinfo=dt_timezone.utc)

# cabeçalho na ordem da Shopee, com as colunas do comprador que nunca podem ser lidas
HEADER = [
    "ID do pedido", "Status do pedido", "Cancelar Motivo", "Status da Devolução / Reembolso", "Número de rastreamento",
    "Data de criação do pedido", "Hora do pagamento do pedido", "Nome do Produto", "Número de referência SKU",
    "Nome da variação", "Preço original", "Preço acordado", "Quantidade", "Returned quantity", "Subtotal do produto",
    "Desconto do vendedor", "Desconto do vendedor", "Cupom do vendedor",
    "Coin Cashback Voucher Amount Sponsored by Seller", "Cupom", "Incentivo Pix Shopee", "Incentivo Pix da loja",
    "Desconto da Leve Mais por Menos do vendedor", "Valor Total", "Taxa de envio pagas pelo comprador",
    "Taxa de Envio Reversa", "Taxa de transação", "Taxa de comissão bruta", "Taxa de comissão líquida",
    "Taxa de serviço bruta", "Taxa de serviço líquida", "Total global", "Nome de usuário (comprador)",
    "Nome do destinatário", "Telefone", "CPF do Comprador", "Endereço de entrega", "CEP", "Observação do comprador",
    "Hora completa do pedido",
]
SECRET = {
    "Número de rastreamento": "BRSEGREDO1", "Nome de usuário (comprador)": "usuario_segredo",
    "Nome do destinatário": "Fulana Segredo", "Telefone": "63999990000", "CPF do Comprador": "00000000000",
    "Endereço de entrega": "Rua Segredo, 1", "CEP": "77000-000", "Observação do comprador": "deixar com segredo",
}


def order(order_id, *items, status="Concluído", created="2026-11-10 09:30", commission="0", service="0", **columns):
    """Linhas de um pedido. `items`: (título, variação, preço, quantidade)."""
    rows = []
    for title, variation, price, quantity in items:
        rows.append({
            **SECRET, "ID do pedido": order_id, "Status do pedido": status, "Data de criação do pedido": created,
            "Hora do pagamento do pedido": created, "Nome do Produto": title, "Nome da variação": variation,
            "Preço original": price, "Preço acordado": price, "Quantidade": quantity, "Returned quantity": 0,
            "Subtotal do produto": str(Decimal(price) * quantity), "Taxa de comissão bruta": commission,
            "Taxa de comissão líquida": commission, "Taxa de serviço bruta": service, "Taxa de serviço líquida": "0",
            **columns,
        })
    return rows


def orders_xlsx(*orders, header=HEADER) -> bytes:
    book = openpyxl.Workbook()
    sheet = book.active
    sheet.title = "orders"
    sheet.append(header)
    for rows in orders:
        for row in rows:
            sheet.append([row.get(name, "0.00" if name.startswith(("Taxa", "Desconto", "Cupom")) else "")
                          for name in header])
    output = io.BytesIO()
    book.save(output)
    return output.getvalue()


def ads_csv(kind, start, end, *rows, shop="0", generated="16/12/2026 12:00", shop_id="111") -> bytes:
    """Relatório de Ads. `rows`: (código, título, gasto) ou (código, título, gasto, cliques, itens, gmv)."""
    general = kind == "general"
    output = io.StringIO()
    write = csv.writer(output, lineterminator="\n").writerow
    write(["Relatório de Todos os Anúncios CPC - Shopee Brasil" if general else "GMV Max da Loja"])
    write(["Nome de Usuário", "loja_teste"])
    write(["ID da Loja", shop_id])
    write(["Data de Criação do Relatório", generated])
    write(["Período", f"{start} - {end}"])
    write([])
    name = "Nome do Anúncio" if general else "Nome do Produto"
    write(["#", name, "ID do produto", "Impressões", "Cliques", "CTR", "Conversões", "Itens Vendidos", "GMV",
           "Despesas"])
    write([1, "GMV Max da Loja", "-", 100, 10, "10.00%", 1, 1, "50.00", shop])
    for number, (code, title, spend, *extra) in enumerate(rows, start=2):
        clicks, items, gmv = extra or (5, 1, "40.00")
        write([number, title, code, 50, clicks, "10.00%", 1, items, gmv, spend])
    return ("﻿" + output.getvalue()).encode()


def statement_csv(start, end, *rows, shop_id="111") -> bytes:
    """Extrato do crédito de Ads. `rows`: (dia, descrição, valor)."""
    output = io.StringIO()
    write = csv.writer(output, lineterminator="\n").writerow
    write(["Histórico de Transações de Anúncios do Shopee"])
    write(["Moeda:", "BRL"])
    write(["Nome do usuário:", "loja_segredo"])
    write(["Período:", f"{start} -- {end}"])
    write(["ID da loja:", shop_id])
    write([])
    write(["Seqüência", "Tempo", "Descrição", "quantidade", "Observação"])
    for number, (day, name, value) in enumerate(rows, start=1):
        write([number, day, name, value, "-"])
    return ("\ufeff" + output.getvalue()).encode()


class ShopTest(TestCase):
    """Loja com dois produtos em estoque. O relógio fica parado em 16/12/2026."""

    def setUp(self):
        clock = patch("django.utils.timezone.now", return_value=HOJE)
        clock.start()
        self.addCleanup(clock.stop)
        self.user = get_user_model().objects.create_superuser("importacao-063")
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.lamp = self.product("Luminária Teste", 10, "20.00")
        self.doll = self.product("Boneco Teste", 10, "15.00")

    def product(self, name, quantity=0, cost="10.00"):
        product = Product.objects.create(name=name)
        if quantity:
            adjust_stock(
                product_id=product.id, delta=quantity, reason="Inicial", actor=self.user, unit_cost=Decimal(cost)
            )
        return product

    def sale(self, product, net, *, sold_on=date(2026, 11, 10), reference="", quantity=1, received=False, **extra):
        """Venda como o dono registrava: só o líquido, sem taxa. Sem `reference`, é uma venda anterior ao número
        obrigatório."""
        key = f"00000000-0000-0000-0000-{Sale.objects.count():012d}"
        sale = create_sale(data={
            "idempotency_key": key, "channel": "shopee", "reference": reference or f"antiga {key[-4:]}",
            "sold_on": sold_on,
            "items": [{"product_id": product.id, "quantity": quantity, "unit_price": Decimal(net) / quantity}],
            **extra,
        }, actor=self.user)
        if not reference:
            Sale.objects.filter(pk=sale.pk).update(reference="")
            sale.refresh_from_db()
        return receive_sale(sale_id=sale.id, actor=self.user) if received else sale

    def upload(self, content, name="arquivo.xlsx"):
        return self.client.post(
            "/api/v1/marketplace/imports/", {"file": SimpleUploadedFile(name, content)}, format="multipart"
        )

    def imported(self, content):
        response = self.upload(content)
        self.assertEqual(response.status_code, 201, response.content)
        return response.json()["summary"]

    def cases(self):
        response = self.client.get("/api/v1/marketplace/reconciliation/")
        self.assertEqual(response.status_code, 200, response.content)
        return {case["order_id"]: case for case in response.json()["orders"]}

    def apply(self, **actions):
        """`apply(PEDIDO1="create")`: aplica a ação de cada pedido, com a venda que a tela mostrou."""
        cases = self.cases()
        return self.client.post("/api/v1/marketplace/reconciliation/apply/", {"orders": [
            {"id": cases[order_id]["id"], "action": action, "sale_id": (cases[order_id]["sale"] or {}).get("id")}
            for order_id, action in actions.items()
        ]}, format="json")

    def applied(self, **actions):
        response = self.apply(**actions)
        self.assertEqual((response.status_code, response.json().get("failed")), (200, []), response.content)
        return Sale.objects.all()

    def link(self, title, product, units=1, variation=""):
        from apps.marketplaces.models import ShopListing

        response = self.client.put("/api/v1/marketplace/product-links/", {
            "listing": str(ShopListing.objects.get(title=title).pk), "variation": variation,
            "product": str(product.pk), "units": units,
        }, format="json")
        self.assertEqual(response.status_code, 200, response.content)

    def stock(self, product):
        return Stock.objects.get(product=product).quantity

    def footprint(self):
        """O que não pode mudar sem comando do dono."""
        return Sale.objects.count(), Movement.objects.count(), CashEntry.objects.count()
