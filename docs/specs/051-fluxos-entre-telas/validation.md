# Validação

Spec entregue em partes: o item 1 (ajuste de estoque) junto com a 043, por ser rápido e proteger os dados; os itens
2 a 7 depois da 048. Esta página cresce a cada parte.

## Item 1 — ajuste de estoque sem compra nem produção (29/11/2026)

| Critério | Prova | Resultado |
|---|---|---|
| 051-C1 | `inventory/tests/test_ajuste_motivos.py`: entrada com "Compra / reposição" e "Produção 3D" recusada com a mensagem, também com maiúsculas e espaços a mais (4 subtestes), e o estoque não muda; contagem, devolução, perda, uso pessoal e saída com o motivo antigo continuam aceitos; movimento antigo com o motivo de compra continua na lista. No navegador: os motivos são Contagem de inventário, Perda / defeito, Uso pessoal e Devolução, com a linha "Comprou ou produziu? Registre em Compras e produção" (link para `/entradas`); pelo BFF, entrada com "Compra / reposição" → 400 com a mensagem. | ok |

Checagens: as mesmas da [validação da 043](../043-validacoes-do-caixa-e-valores/validation.md) (mesma rodada): suíte
completa em PostgreSQL com 420 testes, 420 passaram; `ruff`, `check`, `makemigrations --check`, OpenAPI, `typecheck`
e `build` aprovados. Estoque visto em 375 px (escuro), 768 px e 1366 px (claro), sem rolagem lateral.

Regra em `inventory/domain/adjustments.py` (`ADJUST_REASONS_BLOCKED`, `is_blocked_entry`), aplicada em
`MovementSerializer.validate`. O motivo é texto livre: a comparação ignora maiúsculas e espaços a mais; outros
textos com "compra" escritos à mão não são barrados (a spec cita só os dois motivos).

## Itens 2 a 7 (29/11/2026)

| Critério | Prova | Resultado |
|---|---|---|
| 051-C2 | Menu do computador e gaveta do celular com 11 itens (Visão geral, Produtos, Insumos, Estoque, Compras / produção, Vendas, Caixa, Anúncios, Pesquisa de mercado, Integrações, Ferramentas), lidos no DOM. Produtos tem "Gerenciar categorias", que abre o painel de categorias na própria tela ("Fechar categorias" fecha). `/categorias` continua abrindo, com a nota "Também em Produtos → Gerenciar categorias". | ok |
| 051-C3 | "Nova venda" no menu lateral (1366 px) e na barra de cima do celular (375 px); abre `/vendas?nova=1` com o formulário aberto. | ok |
| 051-C4 | Compras e produção abre com o histórico e o botão "Nova entrada"; o formulário só aparece pelo botão ou pelo link `?nova=1`. Estoque fica para a spec 047 (047-C3), como previsto em `tasks.md`. | ok (Compras e produção) |
| 051-C5 | API: `inventory/tests/test_ajuste_motivos.py::VendasDoProdutoTests` — `GET /sales/?product=<id>` devolve só as vendas com o produto (venda com dois produtos aparece uma vez). Navegador: a janela do produto tem Vender, Registrar compra (Registrar produção nos produtos 3D) e Ver vendas; Vender abre o formulário com o produto e o preço; Registrar compra abre Compras e produção com origem "Compra de produto", o produto e o custo de referência (R$ 12,50); Ver vendas mostra "Mostrando só as vendas de Caneca 048 … Ver todas" e as 2 vendas desse produto. | ok |
| 051-C6 | Venda TESTE-051 registrada pelo atalho: o aviso mostra "Marcar como recebida" e "Nova venda"; "Etiqueta" só aparece quando a venda tem etiqueta (venda direta não tem). | ok |
| 051-C7 | Eyebrow tirado do grupo do menu (`groupOf` em `shared/layout/navigation.ts`), sem texto próprio por tela: Loja em Visão geral, Produtos, Insumos, Estoque, Compras / produção, Vendas, Caixa e `/categorias`; Marketplaces em Anúncios, Pesquisa de mercado e Integrações; Apoio em Ferramentas. | ok |

Checagens:

- Backend: suíte completa em PostgreSQL 17 descartável, **449 testes, 449 passaram, 0 ignorados** (1 novo);
  `ruff` aprovado; OpenAPI regenerada (só o parâmetro `product` em `GET /sales/`).
- Frontend: `lint` 0 erros, `typecheck`, `test` 35/35 e `build`; ponta a ponta 3/3 (todas as telas do menu em 375 e
  1366 px sem erro no console nem rolagem lateral).
- App local em Docker: fluxos vistos em 1366 px (escuro) e 375 px (claro), sem rolagem lateral.

## Decisões

- O menu e o cabeçalho leem a mesma lista (`shared/layout/navigation.ts`): tela nova no menu já ganha o eyebrow certo.
- Os links preenchidos (`?nova=1`, `?produto=`, `?origem=`) são lidos com `useSyncExternalStore`, para não dar
  diferença entre servidor e navegador; o que o usuário muda no formulário vale mais que o link.
- O painel de categorias virou componente (`categories-panel.tsx`), usado em Produtos e em `/categorias`.

## Não verificado

- Produção.
- Leitor de tela de verdade.
- 768 px nesta parte (as telas mudadas usam os mesmos componentes vistos em 375 e 1366 px).

## Percebi, mas não mexi

- Estoque ainda abre com o formulário "Ajustar inventário" à mostra: é a 047-C3.
- A venda de teste TESTE-051 ficou no banco local (a venda não se apaga; pode ser cancelada pela tela).
