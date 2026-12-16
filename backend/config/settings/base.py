"""Configuração comum a todos os ambientes. Tudo que muda por ambiente vem de variável de
ambiente (12-factor); os módulos `production`, `development` e `test` só ajustam o que é
próprio deles. Ver docs/arquitetura.md."""

import os
from datetime import timedelta
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent.parent
DEBUG = os.getenv("DJANGO_DEBUG", "0") == "1"
SECRET_KEY = os.environ["DJANGO_SECRET_KEY"]
ALLOWED_HOSTS = os.getenv("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1,backend,testserver").split(",")
INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "rest_framework_simplejwt.token_blacklist",
    "drf_spectacular",
    "django_filters",
    "apps.accounts",
    "apps.catalog",
    "apps.inventory",
    "apps.sales",
    "apps.finance",
    "apps.integrations",
    "apps.supplies",
    "apps.marketplaces",
]
MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]
ROOT_URLCONF = "config.urls"
TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ]
        },
    }
]
WSGI_APPLICATION = "config.wsgi.application"
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": os.getenv("POSTGRES_DB", "jalapao"),
        "USER": os.getenv("POSTGRES_USER", "jalapao"),
        "PASSWORD": os.getenv("POSTGRES_PASSWORD", ""),
        "HOST": os.getenv("POSTGRES_HOST", "db"),
        "PORT": os.getenv("POSTGRES_PORT", "5432"),
        "CONN_MAX_AGE": 60,
    }
}
if os.getenv("TEST_SQLITE") == "1":
    DATABASES = {"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": BASE_DIR / "db.sqlite3"}}
AUTH_USER_MODEL = "accounts.User"
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]
LANGUAGE_CODE = "pt-br"
TIME_ZONE = "America/Sao_Paulo"
USE_I18N = USE_TZ = True
# Uma etiqueta ZPL da Shopee pode carregar a arte rasterizada e chegar a alguns MB.
DATA_UPLOAD_MAX_MEMORY_SIZE = 8 * 1024 * 1024
STATIC_URL = "/jalapao-store/django-static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
MEDIA_ROOT = BASE_DIR / "media"
# Fotos dos produtos: em produção, no bucket privado do servidor de arquivos da VPS (SILO, S3
# compatível, do traefikproxy — spec 020); sem S3_ENDPOINT_URL, no disco (desenvolvimento e
# testes). O bucket não é público: a foto sai pelo Django, depois do login.
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}
if os.getenv("S3_ENDPOINT_URL"):
    STORAGES["default"] = {
        "BACKEND": "storages.backends.s3.S3Storage",
        "OPTIONS": {
            "endpoint_url": os.environ["S3_ENDPOINT_URL"],
            "bucket_name": os.environ["S3_BUCKET"],
            "access_key": os.environ["S3_ACCESS_KEY"],
            "secret_key": os.environ["S3_SECRET_KEY"],
            "region_name": "us-east-1",
            "addressing_style": "path",
            "signature_version": "s3v4",
            # sem ACL por objeto (o acesso é pela política do bucket) e sem sobrescrever
            "default_acl": None,
            "file_overwrite": False,
        },
    }
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
SESSION_COOKIE_SECURE = CSRF_COOKIE_SECURE = not DEBUG
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
X_FRAME_OPTIONS = "DENY"
CSRF_TRUSTED_ORIGINS = os.getenv("CSRF_TRUSTED_ORIGINS", "https://217.216.82.25").split(",")
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ["rest_framework_simplejwt.authentication.JWTAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["apps.common.permissions.ModelPermissions"],
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "DEFAULT_FILTER_BACKENDS": [
        "django_filters.rest_framework.DjangoFilterBackend",
        # busca e ordenação sem acento e sem diferenciar maiúscula (spec 027)
        "apps.common.filters.FoldedSearchFilter",
        "apps.common.filters.StableOrderingFilter",
    ],
    "DEFAULT_PAGINATION_CLASS": "rest_framework.pagination.PageNumberPagination",
    "PAGE_SIZE": 100,
    "EXCEPTION_HANDLER": "apps.common.exceptions.exception_handler",
    "DEFAULT_THROTTLE_RATES": {"login": "10/min", "forgot": "5/hour"},
}
SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=15),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=1),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "UPDATE_LAST_LOGIN": False,
}
SPECTACULAR_SETTINGS = {
    "TITLE": "Jalapão Store API",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "ENUM_NAME_OVERRIDES": {
        "ProductKindEnum": [("printing", "Impressão 3D"), ("resale", "Revenda")],
        "ReceiptKindEnum": [("purchase", "Compra"), ("production", "Produção")],
        # dois modelos têm campo "channel": venda e conta de marketplace. Sem nomear os
        # dois, o gerador do contrato inventa nome e reclama da colisão. A venda aponta para a
        # própria classe de escolhas, para não desencontrar quando um canal entra (spec 015).
        "SaleChannelEnum": "apps.sales.models.Sale.Channel",
        "MarketplaceChannelEnum": [("shopee", "Shopee"), ("mercado_livre", "Mercado Livre")],
        # compra confirmada ou cancelada: o nome que o contrato já tinha antes dos pedidos de marketplace
        "StatusEnum": [("confirmed", "Confirmada"), ("cancelled", "Cancelada")],
        "MarketplaceOrderStatusEnum": "apps.marketplaces.domain.orders.STATUSES",
        "ReconciliationActionEnum": "apps.marketplaces.api.serializers.ACTIONS",
        "PaymentActionEnum": [("receive", "receive"), ("fix", "fix"), ("reopen", "reopen")],
    },
    "SCHEMA_PATH_PREFIX": "/api/v1",
    "SCHEMA_PATH_PREFIX_TRIM": True,
    # A API não tem rota pública (spec 019): em produção só o BFF do front a chama, pela rede
    # interna. Na cópia local, o Traefik de infra/traefik/local.yml expõe /api/v1/ para a
    # documentação interativa (http://localhost:8080/api/v1/docs/).
    "SERVERS": [{"url": "/api/v1", "description": "Backend (rede interna; local em localhost:8080)"}],
}

# E-mail do sistema (spec 039): SMTP do Gmail com senha de app (variável EMAIL_HOST_USER e segredo
# EMAIL_HOST_PASSWORD no GitHub). Sem os dois o envio fica desligado e a tela não oferece
# "Esqueci minha senha". URL_PUBLICA é a base dos links dos e-mails (já com o prefixo /jalapao-store).
EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"
EMAIL_HOST = os.getenv("EMAIL_HOST", "smtp.gmail.com")
EMAIL_PORT = int(os.getenv("EMAIL_PORT", "587"))
EMAIL_USE_TLS = True
EMAIL_HOST_USER = os.getenv("EMAIL_HOST_USER", "")
EMAIL_HOST_PASSWORD = os.getenv("EMAIL_HOST_PASSWORD", "")
EMAIL_TIMEOUT = 10
DEFAULT_FROM_EMAIL = f"Jalapão Store <{EMAIL_HOST_USER or 'nao-responda@localhost'}>"
# True só em desenvolvimento e testes: o e-mail vai para o console/memória, sem SMTP.
EMAIL_SEM_SMTP = False
URL_PUBLICA = os.getenv("URL_PUBLICA", "http://localhost:3000/jalapao-store").rstrip("/")

# Logs na saída padrão do container (spec 050): `docker compose logs backend` mostra uma linha por evento, com data,
# nível, origem e mensagem. Apps da loja em INFO (ou `DJANGO_LOG_LEVEL`), o resto em WARNING; erro 500 sai com o
# traceback por `django.request`. Nada sensível no log: as mensagens são `evento chave=valor` com id, nunca o dado.
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {"simples": {"format": "%(asctime)s %(levelname)s %(name)s %(message)s"}},
    "handlers": {"console": {"class": "logging.StreamHandler", "formatter": "simples"}},
    "root": {"level": "WARNING", "handlers": ["console"]},
    "loggers": {
        "apps": {"level": os.getenv("DJANGO_LOG_LEVEL", "INFO"), "handlers": ["console"], "propagate": False},
        # o Django vem em INFO por padrão; aqui fica em WARNING, como o resto
        "django": {"level": "WARNING", "handlers": ["console"], "propagate": False},
        "django.request": {"level": "ERROR", "handlers": ["console"], "propagate": False},
    },
}
