# 050 — Logs do backend no container

Origem: auditoria de 29/11/2026 (achado 20).

## Antes

- `config/settings` não tem `LOGGING`. Com `DEBUG` desligado (produção), o Django manda o erro 500 só para
  "e-mail dos admins" (que não está configurado) e **não escreve o erro no log do container**. Quando uma tela
  mostra "Resposta inválida do servidor", não há rastro para descobrir o porquê.
- Os avisos que o código já escreve com `logger.info` (pedido de senha, e-mail desligado) também não aparecem: o
  nível padrão é `WARNING`.
- O gunicorn já escreve o acesso (`--access-logfile -`), então se vê a rota e o código 500, mas não o erro.

## Agora

1. Todo log do Django e dos apps vai para a **saída padrão** do container (o que `docker compose logs backend`
   mostra), uma linha por evento, com data, nível, origem e mensagem.
2. Nível `INFO` para os apps da loja (`apps.*`) e `WARNING` para o resto; erro 500 sai com o traceback.
3. Nível ajustável por variável de ambiente (`DJANGO_LOG_LEVEL`, padrão `INFO`).
4. **Nada sensível no log:** sem senha, token, chave do SILO, conteúdo de ZPL ou dados de cliente (nome, cidade da
   etiqueta). As mensagens que já existem seguem o padrão `evento chave=valor` com id, nunca o dado.

## Suposições

- O log do container é suficiente para o volume da loja; o dono olha pelo `docker compose logs` quando algo falha.
- Os logs ficam no Docker da VPS com a rotação padrão; não há retenção longa.

## Fora do escopo

- Ferramenta externa de erros (Sentry e afins).
- Painel de logs.

## Aceitação

- **050-C1** Com `DEBUG` desligado, uma view que levanta exceção gera no log uma linha de nível `ERROR` com o
  traceback (teste com `assertLogs` em `django.request`).
- **050-C2** `logger.info` de `apps.accounts` aparece no nível padrão (teste com `assertLogs`).
- **050-C3** Um teste varre as mensagens de log dos fluxos de senha e de etiqueta e confirma que não contêm a senha
  nem o ZPL usados no teste.
