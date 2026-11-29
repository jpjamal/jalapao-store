# Validação

## Critérios (29/11/2026)

| Critério | Prova | Resultado |
|---|---|---|
| 049-C1 | `npm test`: 9 arquivos, **32 testes, 32 passaram**. Um arquivo para cada item da spec: `marketplace` (pedidos reais de R$ 79,99 e R$ 229,99 da `docs/calculadora-marketplace.md`, faixas, CPF, Mercado Livre), `custo3d` (conferência 3D Prime 6,83/13,66; multicolor 4,7028/9,41 da spec 024; componentes 20,02/40,05 da spec 041), `roas` (os três casos da validação da 038), `etiquetas` (pedido no ZPL, nome do arquivo, sufixo), `list`, `format`, `pay` e o achatamento de erros do `client`. | ok |
| 049-C2 | `npm run lint`: **0 erros**, 13 avisos (abaixo). `.github/workflows/deploy.yml`, job de qualidade: `npm run lint`, `npm run typecheck`, `npm test` e `npm run build`, nessa ordem; qualquer um que falhe para o job. | ok (CI só confere no push) |
| 049-C3 | `shared/hooks/use-api.test.ts`: primeira chamada responde depois da segunda e a tela fica com a segunda (`fetch` falso que ignora o cancelamento, o pior caso); a chamada anterior é cancelada; `loading`, erro e `reload`; caminho nulo não chama. 4 testes, passaram. | ok |
| 049-C4 | `grep -rn "\.then(set" src --include=*.tsx` (fora dos testes): **nenhum resultado**. Telas e componentes trocados para `useApi`/`useLoad`: Caixa e categorias do Caixa, Produtos e categorias, Insumos, categorias e histórico de insumos, Compras e produção, Estoque, Vendas, Visão geral, Custo de impressão 3D, Orçamento e Login. | ok |
| 049-C5 | `sales-page.tsx` com **184 linhas** (era 705): `components/sale-form.tsx`, `sales-list.tsx` e `sale-detail-dialog.tsx`; a correção já estava em `edit-sale-dialog.tsx` (spec 042). O fluxo de venda passou no teste de ponta a ponta (abaixo). | ok |
| 049-C6 | Playwright local contra o `docker compose` reconstruído com este código (`localhost:8080`), com um usuário de teste comum (não superusuário) criado só no banco local e senha gerada, passada por variável de ambiente. **"login, registrar venda, receber e cancelar": passou.** "todas as telas do menu" em 375 e 1366 px: **11 de 12 telas passaram** nas duas larguras, sem erro de JavaScript, sem resposta 5xx e sem rolagem lateral. **Visão geral reprovou** por rolagem lateral: o cartão do saldo mostra "R$ 1.000.000.000.778,39" (o lançamento de teste de R$ 999 bilhões que a auditoria deixou no banco local) e o texto passa do cartão. É o achado 2 da auditoria, que a spec 046 corrige. Documentado no README do frontend. | **parcial**: o teste está certo e acusa um defeito real que é da 046 |

## Checagens

- `npm run lint` 0 erros · `npm run typecheck` aprovado · `npm test` 32/32 · `npm run build` aprovado.
- Backend sem mudança nesta spec.
- Dependências novas, todas com versão exata no `package.json` e conferidas no registro do npm em 29/11/2026:
  `vitest` 5.1.2, `@testing-library/react` 16.3.3, `@testing-library/dom` 10.4.2, `jsdom` 31.0.1, `eslint` 9.39.5,
  `eslint-config-next` 16.3.6 (a mesma versão do `next`), `@playwright/test` 1.65.1. ESLint ficou na 9: na 10, os
  plugins `import`, `react` e `jsx-a11y` que o `eslint-config-next` usa ainda não aceitam. A configuração segue a
  documentação oficial do Next 16 (`eslint.config.mjs` com `core-web-vitals` e `typescript`; `next lint` não existe
  mais). Navegador do Playwright (Chromium Headless Shell 159, 124 MB) baixado na máquina com autorização do dono.

## Decisões e diferenças em relação ao plano

- O hook tem duas formas: `useApi(caminho)` e `useLoad(chave, função)`, para as listas que juntam várias páginas
  (`allProducts`, `allSupplies`, peças do orçamento). `allProducts` e `allSupplies` passaram a aceitar o sinal de
  cancelamento.
- ESLint com as regras novas do React (o "React Compiler") apontou 26 erros no código existente. Corrigidos sem
  mudar o que a tela faz: dados pelo hook; estado derivado em vez de copiado num efeito (texto do seletor de
  produto, menu do celular, embalagem padrão da venda); chave de tentativa criada no `useState`; aviso de "senha
  nova" lido com `useSyncExternalStore`; refs atualizados depois de renderizar; `useMemo` desnecessário tirado do ROAS.
- Ficaram 7 exceções `eslint-disable`, cada uma com o motivo escrito ao lado: Anúncios (3: produto vindo de
  `?product=`, fotos do produto, formulário recarregado com o rascunho), as duas buscas de categoria do Mercado
  Livre, o editor de etiqueta da venda e os valores da impressora guardados no navegador. Todas já descartam
  resposta velha ou só rodam ao montar.
- O erro do formulário de venda agora aparece dentro do próprio formulário, logo acima dos campos (antes ficava
  no aviso do topo da página, logo acima do formulário).
- O teste de ponta a ponta faz as chamadas de preparo de dentro da página: o BFF recusa chamada sem a origem do app
  (proteção contra outro site usar a sessão).
- O usuário de teste do banco local não pôde ser apagado (vendas e movimentos do teste ligados a ele, e o histórico
  não se apaga): ficou desativado e sem senha utilizável.

## Não verificado

- CI no GitHub: só roda depois do push.
- O teste de ponta a ponta no CI (fica para depois, como diz a spec).
- Leitor de tela.

## Percebi, mas não mexi

- 13 avisos do ESLint: 10 `<img>` em vez de `next/image` (trocar muda como as imagens carregam e o caminho base
  `/jalapao-store`), 2 `window.location.assign` para o login (de propósito: recarrega a página toda e limpa o estado
  depois de sair ou perder a sessão) e 1 no `postcss.config.mjs` (exportação anônima, padrão do Next).
- Anúncios: o formulário recarregado por efeito daria lugar a `key` no componente; refatoração maior, com conta do
  Mercado Livre para testar.
- O cartão de saldo da Visão geral estoura com número grande (spec 046).

## Depois da spec 045 (29/11/2026)

O painel novo quebra o número grande dentro do cartão. O teste de ponta a ponta passou **inteiro, 3 de 3**, inclusive
a Visão geral em 375 e 1366 px. O 049-C6 fica ok.
