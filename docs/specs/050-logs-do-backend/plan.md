# Plano

- `config/settings/base.py`: `LOGGING` com `version: 1`, `disable_existing_loggers: False`, um handler
  `console` (`logging.StreamHandler`, saída padrão) e um formatter simples
  (`"%(asctime)s %(levelname)s %(name)s %(message)s"`).
  - `root`: `WARNING`, handler `console`.
  - `apps`: nível de `DJANGO_LOG_LEVEL` (padrão `INFO`), handler `console`, `propagate: False`.
  - `django.request`: `ERROR`, handler `console` (traz o traceback do 500).
- `config/settings/test.py`: manter os logs desligados ou em `WARNING` para a suíte não ficar barulhenta, sem
  quebrar os testes com `assertLogs` (que capturam mesmo assim).
- `.env.example` e `docker-compose.deploy.yml`: `DJANGO_LOG_LEVEL` opcional, documentado.
- `docs/operations.md`: como ver o log (`docker compose ... logs --tail 200 backend`) e o que procurar.
- Testes em `apps/common/tests/test_logs.py`.
