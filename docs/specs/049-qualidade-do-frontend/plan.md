# Plano

**Dependências** (confirmar a versão estável atual no npm e travar exata no `package.json`; nada de pacote que não
esteja no registro oficial)
- `vitest`, `@testing-library/react`, `jsdom` (testes).
- `eslint`, `eslint-config-next` (o Next 16 não tem mais `next lint`: usar o ESLint direto com a configuração
  "flat" que a documentação do Next 16 indica; conferir na doc oficial antes de configurar).
- `@playwright/test` (só para o teste local).

**Scripts (`frontend/package.json`)**
- `"lint": "eslint ."`, `"test": "vitest run"`, `"e2e": "playwright test"`.

**Testes unitários**
- Arquivos `*.test.ts` ao lado do código (`features/tools/lib/marketplace.test.ts` etc.). Exemplos tirados dos
  docs e das validações das specs, com o valor esperado escrito no teste.
- `vitest.config.ts` com o alias `@/` igual ao `tsconfig.json`.

**Hook de dados**
- `shared/hooks/use-api.ts`: `useApi<T>(path: string | null)` com `AbortController` (o `api()` passa a aceitar
  `signal` em `options`, que já é repassado ao `fetch`) e um contador de chamada para ignorar resposta velha mesmo
  sem abort. `reload()` refaz a chamada atual.
- Trocar nas telas: começar por `sales-page.tsx`, `products-page.tsx`, `cash-page.tsx`, `receipts-page.tsx`,
  `supplies-page.tsx`, `stock-page.tsx`, `listings-page.tsx` e depois o resto da lista do `grep`.

**Tela de vendas**
- `features/sales/components/sale-form.tsx` (itens, canal, valores, insumos, etiqueta),
  `sales-list.tsx` (toolbar, tabela, ações, janela de visualização), `sale-edit-form.tsx`. Estado compartilhado
  mínimo na página (lista recarrega depois de criar/corrigir).
- Fazer a divisão **antes** da spec 048 se as duas forem implementadas em sequência (a 048 encaixa no
  `sale-form.tsx`); se a 048 vier antes, dividir depois sem mudar comportamento.

**Ponta a ponta**
- `frontend/e2e/` com `playwright.config.ts` apontando para `http://localhost:8080/jalapao-store`. Usuário de teste
  criado por um script de preparo (`backend/apps/accounts/management/commands/bootstrap_users.py` ou um comando
  novo só para teste), com senha lida de variável de ambiente, nunca escrita no código.

**CI (`.github/workflows/deploy.yml`, job de qualidade)**
- Antes do `npm run build`: `npm run lint`, `npm run typecheck`, `npm test`.
