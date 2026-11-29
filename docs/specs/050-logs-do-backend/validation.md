# Validação

## Critérios (29/11/2026)

| Critério | Prova | Resultado |
|---|---|---|
| 050-C1 | `apps/common/tests/test_logs.py::ErroDoServidorTests`: com `DEBUG` desligado, uma rota que levanta exceção dá 500 e gera em `django.request` uma linha `ERROR` com `exc_info` e "RuntimeError: falha de teste 050" no texto. No container local (configuração de produção do Django, mesmos handlers), a mesma falha simulada escreveu `2026-11-29 19:26:21,352 ERROR django.request Internal Server Error: /quebra/` seguida do traceback completo. | ok |
| 050-C2 | `test_050_C2_info_dos_apps_aparece_no_nivel_padrao`: `apps.accounts.services` habilitado em INFO e `django.db.backends` não (o resto em WARNING). No container local, um pedido de "Esqueci minha senha" pelo app apareceu em `docker compose logs backend` como `2026-11-29 19:26:11,482 INFO apps.accounts.services senha.pedido_sem_envio`, sem o e-mail digitado. | ok |
| 050-C3 | `test_050_C3_fluxos_de_senha_e_etiqueta_sem_senha_nem_zpl`: captura tudo (raiz e `apps.*`) em DEBUG durante o pedido de senha, a troca de senha e uma venda com etiqueta ZPL; o log tem `senha.redefinida` e **não** tem a senha antiga, a nova, o código do link, `^XA` nem o nome e a cidade do destinatário. | ok |

## Checagens

- `ruff check . --exclude migrations`, `manage.py check` e `makemigrations --check`: aprovados (sem migração).
- Suíte completa em PostgreSQL 17 descartável: **424 testes, 424 passaram, 0 ignorados** (4 novos).
- `test.py` usa os mesmos níveis de produção, com a saída para `NullHandler` (suíte sem barulho); os testes com
  `assertLogs` capturam mesmo assim. O teste da configuração confere a de produção (`config.settings.base`).
- `DJANGO_LOG_LEVEL` opcional no `docker-compose.deploy.yml` (padrão `INFO`) e no `.env.example`; como ver e o que
  procurar no log em `docs/operations.md`.

## Decisões

- O logger `django` ficou explicitamente em `WARNING`: o padrão do Django é `INFO`, e a spec pede `WARNING` para tudo
  que não é da loja. `django.request` em `ERROR` traz o traceback do 500.
- A falha de 500 no container foi simulada num processo à parte dentro do container (mesmas configurações), para não
  pôr uma rota quebrada no app. O caminho do gunicorn até o log do container foi provado pela linha INFO acima.

## Não verificado

- O log em produção: só depois do deploy (tarefa aberta).

## Percebi, mas não mexi

- O cliente do Mercado Livre (`integrations/infrastructure/mercado_livre/cliente.py`) escreve em WARNING até 800
  caracteres do corpo da resposta quando a chamada falha. Costuma ser a mensagem de erro do Mercado Livre, mas pode
  trazer dado do pedido. Vale trocar por código e mensagem curta quando a integração for revista.
