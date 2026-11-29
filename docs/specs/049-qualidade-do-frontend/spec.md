# 049 — Qualidade do frontend: testes, ESLint, resposta antiga descartada e tela de vendas dividida

Origem: auditoria de 29/11/2026 (achados 17, 18 e 19).

## Antes

- O frontend **não tem nenhum teste**. As contas das ferramentas (taxas de marketplace, custo de impressão 3D,
  ROAS, etiquetas, orçamento) e as regras de busca e ordenação na tela (`shared/lib/list.ts`) só são conferidas à
  mão. Uma mudança pode quebrar um cálculo de preço sem ninguém ver.
- O código tem comentários `eslint-disable`, mas o **ESLint não está instalado** nem roda no CI: as regras de hooks
  do React não são checadas.
- As listas carregam com `api(...).then(setRows)` sem descartar a resposta antiga. Ao digitar na busca ou trocar
  filtro rápido, uma resposta lenta da busca anterior pode chegar depois e **mostrar a lista errada**. São 23 telas
  ou componentes com esse padrão.
- `sales-page.tsx` tem 705 linhas: formulário, lista, correção, etiqueta e importação no mesmo arquivo.

## Agora

1. **Testes unitários (Vitest)** para o que é conta ou regra pura no frontend:
   - `features/tools/lib/`: `marketplace.ts`, `custo3d.ts`, `roas.ts`, `etiquetas.ts` (partes que não dependem do
     navegador), conferindo com exemplos já documentados em `docs/calculadora-marketplace.md`,
     `docs/custo-impressao-3d.md` e na validação das specs 038 e 041;
   - `shared/lib/list.ts` (busca sem acento, ordem de número como número), `shared/lib/format.ts` (`brl`),
     `shared/lib/pay.ts`;
   - o achatamento de erros do `shared/api/client.ts`.
2. **ESLint** com a configuração do Next e as regras de hooks do React. Os `eslint-disable` que existem continuam
   só onde têm comentário explicando por quê.
3. **CI**: o job de qualidade passa a rodar `npm run lint`, `npm run typecheck` e `npm test` antes do build.
4. **Resposta antiga descartada.** Um hook só, `useApi`/`useApiList`, carrega dados, ignora a resposta que não é a
   da última chamada (e cancela a anterior quando possível) e expõe `data`, `error`, `loading` e `reload`. As telas
   trocam o `useEffect` + `then(setRows)` pelo hook.
5. **Tela de vendas dividida** em componentes dentro de `features/sales/components/`: formulário de venda, lista,
   correção. A página só junta. Sem mudança visível para o dono.
6. **Teste de ponta a ponta (Playwright), só local por enquanto:** login, registrar venda, receber, cancelar, e
   abrir cada tela do menu em 375 e 1366 px sem erro no console. Roda contra o `docker compose` local com um banco
   descartável. Entrar no CI fica para depois (precisa subir a pilha inteira no runner).

## Suposições

- Testes unitários cobrem regra pura; a tela inteira é coberta pelo teste de ponta a ponta local.
- Um hook próprio basta para o volume da loja; biblioteca de cache de dados só se o dono pedir.

## Fora do escopo

- Trocar o padrão de busca de dados por biblioteca (React Query/SWR): o hook próprio resolve o problema com menos
  dependência.
- Cobertura mínima obrigatória.

## Aceitação

- **049-C1** `npm test` roda e passa, com testes para cada arquivo listado no item 1.
- **049-C2** `npm run lint` passa sem erro; o CI roda lint, typecheck e testes, e falha se algum falhar.
- **049-C3** Teste do `useApiList`: duas chamadas seguidas em que a primeira responde depois; a tela fica com o
  resultado da segunda.
- **049-C4** Nenhuma tela usa mais `.then(setRows)`/`.then(setData)` direto em `useEffect` para listas (`grep`).
- **049-C5** `sales-page.tsx` com menos de 250 linhas; o fluxo de venda funciona igual (teste de ponta a ponta).
- **049-C6** O teste de ponta a ponta local passa e está documentado no README do frontend.
