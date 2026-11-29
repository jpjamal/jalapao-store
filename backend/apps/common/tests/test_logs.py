"""Spec 050 — logs do backend na saída do container, sem dado sensível."""

import logging
import re
import uuid
from contextlib import ExitStack
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core import mail
from django.core.cache import cache
from django.http import HttpResponse
from django.test import Client, SimpleTestCase, TestCase, override_settings
from django.urls import path
from rest_framework.test import APIClient

from apps.catalog.models import Product
from config.settings import base
from apps.inventory.services import adjust_stock


def view_que_quebra(request):
    raise RuntimeError("falha de teste 050")


def view_ok(request):
    return HttpResponse("ok")


urlpatterns = [path("quebra/", view_que_quebra), path("ok/", view_ok)]


class ConfiguracaoDosLogsTests(SimpleTestCase):
    def test_saida_padrao_formato_e_niveis(self):
        config = base.LOGGING  # a de produção; nos testes a saída vai para o nada
        self.assertEqual(config["handlers"]["console"]["class"], "logging.StreamHandler")
        self.assertIn("%(asctime)s %(levelname)s %(name)s %(message)s", config["formatters"]["simples"]["format"])
        self.assertEqual(config["root"]["level"], "WARNING")
        self.assertEqual(config["loggers"]["django"]["level"], "WARNING")
        self.assertEqual(config["loggers"]["django.request"]["level"], "ERROR")

    def test_050_C2_info_dos_apps_aparece_no_nivel_padrao(self):
        self.assertTrue(logging.getLogger("apps.accounts.services").isEnabledFor(logging.INFO))
        # o resto do Django fica em WARNING: INFO dele não entra
        self.assertFalse(logging.getLogger("django.db.backends").isEnabledFor(logging.INFO))
        with self.assertLogs("apps.accounts", level="INFO") as captured:
            logging.getLogger("apps.accounts.services").info("senha.pedido_sem_envio")
        self.assertIn("senha.pedido_sem_envio", captured.output[0])


@override_settings(ROOT_URLCONF=__name__, DEBUG=False)
class ErroDoServidorTests(SimpleTestCase):
    def test_050_C1_erro_500_sai_no_log_com_traceback(self):
        client = Client(raise_request_exception=False)
        with self.assertLogs("django.request", level="ERROR") as captured:
            response = client.get("/quebra/")
        self.assertEqual(response.status_code, 500)
        record = captured.records[0]
        self.assertEqual(record.levelname, "ERROR")
        self.assertIsNotNone(record.exc_info)
        self.assertIn("RuntimeError: falha de teste 050", captured.output[0])


class NadaSensivelNoLogTests(TestCase):
    SENHA_ANTIGA = "senha-antiga-050-ABC"
    SENHA_NOVA = "senha-nova-forte-050-XYZ"
    ZPL = "^XA^FO20,20^A0N,30,30^FDMaria Destinataria Palmas TO 2511290ABC12DE^FS^XZ"

    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.user = get_user_model().objects.create_user(
            "dono050", email="dono050@exemplo.com", password=self.SENHA_ANTIGA, is_superuser=True,
        )

    def capturar(self):
        """Captura tudo (raiz e apps.*, que não propaga) em DEBUG durante o fluxo."""
        stack = ExitStack()
        raiz = stack.enter_context(self.assertLogs(level="DEBUG"))
        apps = stack.enter_context(self.assertLogs("apps", level="DEBUG"))
        return stack, raiz, apps

    def test_050_C3_fluxos_de_senha_e_etiqueta_sem_senha_nem_zpl(self):
        stack, raiz, apps = self.capturar()
        with stack:
            logging.getLogger("apps").debug("inicio do fluxo")  # garante captura mesmo sem log do fluxo
            logging.getLogger().debug("inicio do fluxo")
            with override_settings(EMAIL_SEM_SMTP=True):
                self.client.post("/api/v1/auth/forgot-password/", {"email": "dono050@exemplo.com"}, format="json")
                codigo = re.search(r"redefinir-senha/([0-9a-f]{64})", mail.outbox[-1].body).group(1)
                resposta = self.client.post(
                    f"/api/v1/auth/reset-password/{codigo}/",
                    {"password": self.SENHA_NOVA, "password_confirmation": self.SENHA_NOVA},
                    format="json",
                )
                self.assertEqual(resposta.status_code, 200, resposta.content)
            self.client.force_authenticate(self.user)
            produto = Product.objects.create(name="Produto log")
            adjust_stock(product_id=produto.id, delta=2, reason="Inicial", actor=self.user, unit_cost=Decimal("1"))
            venda = self.client.post("/api/v1/sales/", {
                "idempotency_key": str(uuid.uuid4()), "channel": "direct",
                "items": [{"product_id": str(produto.id), "quantity": 1, "unit_price": "10.00"}],
                "zpl": self.ZPL, "label_name": "Maria Destinataria", "label_city": "Palmas",
            }, format="json")
            self.assertEqual(venda.status_code, 201, venda.content)
        texto = "\n".join(raiz.output + apps.output)
        self.assertIn("senha.redefinida", texto)  # o fluxo de senha escreveu no log
        for proibido in (self.SENHA_ANTIGA, self.SENHA_NOVA, codigo, "^XA", "Maria Destinataria", "Palmas"):
            self.assertNotIn(proibido, texto)
