# Validação

## Critérios (10/12/2026)

| Critério | Prova | Resultado |
|---|---|---|
| 060-C1 | Teste: categoria ativa, conta como despesa, não é filamento; os quatro insumos com a unidade certa, ativos, saldo 0, sem custo e com o aviso. No Postgres local, depois de reconstruir: a migração aplicada e os quatro insumos listados. | ok |
| 060-C2 | Teste: compra de 2 rolos de Fita durex a R$ 6,50, paga; a despesa de insumos sobe R$ 13,00. | ok |
| 060-C3 | Testes: "Colas e fitas" vazia fica desativada; com insumo, rodar de novo não a mexe. Postgres local: desativada. | ok |
| 060-C4 | Testes: rodar duas vezes mantém uma categoria e quatro insumos; categoria e insumo com outras maiúsculas são reaproveitados, sem trocar a unidade. | ok |

## Checagens

- Backend: 490 testes ok (6 novos); `makemigrations --check` sem mudança; `spectacular --validate --fail-on-warn`
  código 0.
- Frontend não mudou.

## Ajustes em testes antigos

Quatro testes contavam todos os insumos do banco e passaram a ver os quatro semeados. Eles agora os tiram no
`setUp`. O teste da migração da spec 026 ganhou "Material de consumo" na lista de categorias esperadas.

## Não verificado

- Verificação independente: mudança só de dados, sem tela nem API.
- Ponta a ponta: nenhuma tela mudou.
