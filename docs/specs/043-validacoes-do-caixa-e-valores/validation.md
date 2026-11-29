# Validação

## Critérios (29/11/2026)

| Critério | Prova | Resultado |
|---|---|---|
| 043-C1 | `test_043_C1_data_futura_recusada` (400 com "O lançamento não pode ter data futura.") e `test_043_C1_hoje_e_passado_aceitos` (hoje e 90 dias atrás: 201). No navegador, pelo BFF: amanhã → 400 com a mesma mensagem. | ok |
| 043-C2 | `test_043_C2_acima_do_teto_recusado` e `test_043_C2_no_teto_aceito`, um subteste por rota e campo (15): Caixa; preço e custo do produto; mão de obra, custo fixo e preço do kg da peça 3D; custo da entrada de produto; custo do ajuste de estoque; preço do rolo; custo da compra e do ajuste de insumo; preço, desconto, taxa e frete da venda. R$ 1.000.000,01 → 400 com a mensagem; R$ 1.000.000,00 → 200/201. | ok |
| 043-C3 | `test_043_C3_correcao_de_venda_respeita_o_teto`: `PATCH /sales/{id}` recusa preço, desconto, taxa e frete acima do teto, e também produto novo na correção (spec 042). | ok |
| 043-C4 | Navegador (app local): no Caixa, `amount` com `max=1000000` e data com `max=hoje`; 1.000.000,01 e amanhã ficam inválidos no próprio campo ("O valor deve ser menor ou igual a 1000000." / "O valor deve ser 29/11/2026 ou anterior.") e o envio é bloqueado; 1.000.000,00 e hoje são válidos. O `max` está em todos os campos de dinheiro (componente `MoneyField` e os campos escritos à mão em Compras e produção, Estoque, Vendas, edição de venda, Insumos e ações de insumo). | ok |

## Checagens

- Backend (uv, ambiente em pasta temporária porque `backend/.venv` está quebrado nesta máquina):
  - `ruff check . --exclude migrations`: aprovado.
  - `manage.py check`: sem problemas.
  - `makemigrations --check --dry-run`: sem mudanças (o teto é regra de entrada, sem migração).
  - `spectacular --validate --fail-on-warn`: aprovado, gerado com as configurações de PostgreSQL.
  - Suíte completa em PostgreSQL 17 descartável (porta 55432, apagado depois): **420 testes, 420 passaram, 0
    ignorados**. Em SQLite: 420, OK (6 ignorados, que só rodam em PostgreSQL).
- Frontend: `npm run typecheck` e `npm run build` aprovados.
- Telas vistas em 375 px (escuro), 768 px (claro) e 1366 px (claro), sem rolagem lateral.

## Diferenças em relação ao plano

- O plano cita `ItemPriceInput`; desde a spec 042 o campo é `ItemEditInput` (preço de item existente ou de produto
  novo). O teto vale nele.
- O plano diz que o `maximum` aparece no `openapi.yml`. Não aparece: o drf-spectacular descreve decimal como texto
  (`type: string`, com `pattern`) e não publica o máximo. A regra é aplicada e testada na API.
- O comando do pedido grava o contrato em `docs/openapi.yml` (raiz). O arquivo versionado é
  `backend/docs/openapi.yml`; o contrato foi gravado nele. O diff desta spec troca `int64` por `int32` em 11 campos:
  é a correção de um contrato que as specs 041 e 042 geraram com SQLite (que inventa `int64`), não mudança de API.
- Preço por kWh da peça 3D também ganhou o teto (é dinheiro, com 4 casas).

## Não verificado

- O app pelo `docker compose` em `localhost:8080` com o usuário `auditoria`: a conferência foi no ambiente
  descartável desta sessão (backend com SQLite em WSL + `next dev`), com o usuário de teste dele.
- Leitor de tela.

## Percebi, mas não mexi

- Preço do rascunho de anúncio (`ListingDraftSerializer.price`) não está na lista da spec e ficou sem teto.
- `MoneyField` do frontend também é usado em potência (W) e margem (%) da peça 3D: eles ganharam o mesmo `max` na
  tela (inofensivo, a API não limita esses campos). A spec 046 mexe nos formulários e pode separar.
