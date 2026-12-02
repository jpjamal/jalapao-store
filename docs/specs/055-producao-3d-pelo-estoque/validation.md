# Validação

## Critérios (02/12/2026)

| Critério | Prova | Resultado |
|---|---|---|
| 055-C1 | `features/inventory/production.test.ts`: aviso para peça 3D com entrada (com e sem insumos cadastrados); nada para saída, zero, produto sem parâmetros 3D ou sem produto. Navegador: "Luminaria Air FOrm" e "suporte shenlong" com quantidade 2 e 3 mostram o aviso (texto, ícone, `role="status"`); com −1 o aviso some. | ok |
| 055-C2 | Mesmo teste: o link leva `nova=1&origem=producao&produto=<id>&quantidade=<n>`. Navegador: "Registrar como produção" abriu Compras e produção com Origem "Produção própria / 3D", o produto, quantidade 2 e o custo do cadastro. | ok |
| 055-C3 | `composition` saiu de `receipts-page.tsx` para `features/inventory/production.ts`; a tela de produção e o aviso usam a mesma função. Teste: gramas para cima (120,5 g × 3 → 362 g), componentes por peça, texto "1.200 g de PLA Preto" e "6× Led". | ok |

## Checagens

- Frontend: `lint` 0 erros, `typecheck`, `test` 56/56 (3 novos), `build`; ponta a ponta 4/4.
- Backend: sem mudança (a API já devolve `printing`; a baixa continua em `production_requirements`).
- Larguras: 375 px (tema claro), 768 px (claro) e a largura do painel no tema escuro, sem rolagem lateral.
- Contraste do texto do aviso sobre o fundo de atenção: 13,4:1 no claro e 11,2:1 no escuro; o título usa a cor do
  selo de atenção da spec 052, já medida.

## Decisões

- O aviso não bloqueia: contagem que achou peça a mais continua sendo ajuste (escolha do dono, 02/12/2026).
- O botão é um link com a aparência do botão de contorno; ganhou a fonte dos botões (`--font-display`), que a regra
  global só aplica a `<button>`.

## Não verificado

- O aviso com a lista de insumos (filamento e componentes) numa linha real: nenhum produto 3D da cópia local tem
  filamento ou componente cadastrado; a lista foi vista só no teste.
- Produção.

## Percebi, mas não mexi

- Em produção, a "Luminaria Onepiece GOMU Media" não tem filamento nos parâmetros 3D, só o LED: a produção dela não
  baixa filamento. Na cópia local, nenhum produto 3D tem filamento ou componente cadastrado.
- Links com cara de botão (`ListAction` e outros) também não pegam a fonte dos botões: a regra global de
  `globals.css` vale só para `<button>`.
