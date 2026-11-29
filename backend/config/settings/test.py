"""Testes: hash de senha rápido e arquivos de mídia num diretório temporário.
O CI usa este módulo (DJANGO_SETTINGS_MODULE=config.settings.test)."""

import tempfile

from config.settings.base import *  # noqa: F403

PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]
MEDIA_ROOT = tempfile.mkdtemp(prefix="jalapao-media-teste-")
EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
EMAIL_SEM_SMTP = True

# Testes: os níveis são os de produção, mas a saída vai para o nada, para a suíte não ficar barulhenta. Os testes
# que conferem log usam `assertLogs`, que captura mesmo assim (spec 050).
LOGGING = {**LOGGING, "handlers": {"console": {"class": "logging.NullHandler"}}}  # noqa: F405
