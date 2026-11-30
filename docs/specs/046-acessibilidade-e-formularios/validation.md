# Validação

## Critérios (29/11/2026)

| Critério | Prova | Resultado |
|---|---|---|
| 046-C1 | `checar_tokens.py --par … --min 3`. Antes: `#c9b79e` sobre `#f7f2ea` 1,75:1 e `#574026` sobre `#17100a` 1,94:1 (reprovados). Agora, claro `#8f7a60`: 3,68:1 sobre o fundo, 4,04:1 sobre o cartão, 3,40:1 sobre `--muted`; escuro `#8a6a45`: 3,79:1 sobre o fundo, 3,55:1 sobre o cartão, 3,27:1 sobre `--muted`. Mesmo tom da paleta. Campo com erro ganha a borda de perigo. | ok |
| 046-C2 | Testes `shared/api/client.test.ts` (erro da API carrega os erros por campo, com chave achatada: `items.1.quantity`, `printing.weight_g`) e `shared/components/form-errors.test.ts` (formulário com `noValidate`; campo obrigatório vazio marca `aria-invalid`, liga a mensagem por `aria-describedby`, foca o campo e não envia; teto de R$ 1 milhão com a mesma mensagem da API ao sair do campo e some ao corrigir; erro da API vai para o campo e o que não tem campo na tela volta para o bloco do topo). Aplicado em Vendas, Produtos, Compras e produção, Insumos (cadastro e ações), Caixa e Estoque. Navegador: venda com 50 unidades e 1 em estoque → "Estoque insuficiente para Caneca 048 …" embaixo da quantidade da linha, `aria-invalid="true"`, foco no campo, bloco do topo vazio. | ok |
| 046-C3 | `grep window.confirm src` vazio. Cancelar venda, cancelar compra/produção e cancelar compra de insumo usam o `ConfirmDialog` com botão de verbo e cor de perigo (`danger`); a saída é "Voltar"; "Excluir venda" também ficou com a cor de perigo. Só com teclado, em Vendas: Enter no botão da linha abre "Cancelar venda?" com o foco em "Cancelar venda" (fundo `#8f210b`); Esc fecha; Enter de novo e Enter no botão cancelam a venda TESTE-051 ("Venda cancelada e estoque reposto.", selo Cancelada). Ponta a ponta atualizado para a janela nova. | ok |
| 046-C4 | Script de medição (todo botão, link, campo, lista e `summary` visível em `main`; fica de fora só link no meio de texto, exceção da WCAG, e o campo de arquivo `sr-only`, cujo alvo é o rótulo). Antes: botões de ordenar coluna 21 px de altura, título da linha 21 px, links do painel 20 px. Depois, 1366 px: 0 controles abaixo de 24 px em Visão geral, Produtos, Insumos, Estoque, Compras e produção, Vendas (144 controles), Caixa, Anúncios, Integrações, Ferramentas e Orçamento; 375 px: Vendas 0 de 131. Caixas de seleção com 24 px em todo o app. | ok |
| 046-C5 | Valor de 13 dígitos (R$ 1.234.567.890.123,00) colocado nos cartões do painel e numa célula de Vendas: 1366 px, cartões e célula sem estourar e sem rolagem da página; 375 px, o valor quebra dentro do cartão (84 px de altura, dentro da borda) e a célula do cartão de venda também; página com 375 px. | ok |

## Checagens

- Backend: sem mudança nesta spec (`git status backend` vazio); a suíte segue a da 052 (456 de 456 em PostgreSQL).
- Frontend: `lint` 0 erros (12 avisos, os mesmos de antes), `typecheck`, `test` 43/43 (4 novos) e `build`; ponta a
  ponta 3/3, com o cancelamento pela janela nova.
- App local em Docker: 1366 px claro, 375 px claro e escuro.

## Decisões

- Erro no campo por contexto (`FormErrorsProvider` + `useFormErrors`): o `Input` e o `Select` novos acham o próprio
  erro pelo `name` (ou `data-field`), então as telas só ligam o formulário; o resto do código não mudou. O
  `ApiError` mantém o `message` de antes, então quem só mostra o bloco do topo continua igual.
- O estoque insuficiente na venda vem da API como `quantity`, sem o número da linha; a tela põe o erro na linha do
  produto citado na mensagem. Mudar o formato do erro na API mexeria no contrato sem necessidade.
- A checagem local roda no `onSubmitCapture` e para o envio antes do `onSubmit` da tela; a mensagem do teto de
  dinheiro é a mesma da API (spec 043).
- O bloco de erro do topo agora rola até ficar à vista quando aparece.

## Não verificado

- Leitor de tela de verdade (atributos conferidos no DOM e nos testes).
- 768 px e o tema escuro em 1366 px nesta spec.
- Produção.

## Percebi, mas não mexi

- Na linha de item da venda, o erro embaixo da quantidade desalinha os campos vizinhos (a linha alinha pela base).
- A aba do navegador embutido ficou presa no esqueleto da Visão geral depois de várias reconstruções do container;
  numa aba nova e no teste de ponta a ponta a tela carrega normal. O registro do service worker falha no
  `localhost:8080` ("An unknown error occurred when fetching the script"), sem efeito nas telas.
- `window.location.assign` no cliente da API e no menu gera aviso do ESLint do Next (já existia).
