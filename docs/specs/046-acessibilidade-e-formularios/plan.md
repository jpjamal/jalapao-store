# Plano

**Tokens (`app/globals.css`)**
- `--input`: escolher no mesmo tom da paleta um valor com 3:1 (medido na auditoria: `#8f7a60` dá 3,68:1 sobre
  `#f7f2ea` e 4,04:1 sobre `#fffdf9`; `#8a6a45` dá 3,79:1 sobre `#17100a` e 3,55:1 sobre `#201710`). Medir com
  `python ~/.claude/skills/design-system-ui-ux/scripts/checar_tokens.py --par "<cor>" "#f7f2ea" --min 3` e contra
  `#fffdf9`; no escuro contra `#17100a` e `#201710`. Anotar os números no `validation.md`.
- `--border` (divisória, não é controle) pode ficar como está.

**Erro no campo**
- `shared/api/client.ts`: além da mensagem de texto, a exceção carrega `fields: Record<string, string[]>` com os
  erros por campo do backend (chaves originais da API, ex.: `items[0].quantity` achatado como `items.0.quantity`).
  Criar `class ApiError extends Error { fields; status }`; o `throw new Error(...)` vira `throw new ApiError(...)`
  (o `message` continua igual, então o resto do código não quebra).
- `shared/components/fields.tsx` (já existe, com `Field` e `MoneyField`): o campo aceita `error?: string` e liga
  `aria-invalid`, `aria-describedby` e a mensagem embaixo. Campos escritos direto com `<Input>` nas telas passam a
  usar `Field` ou recebem as mesmas props. Hook `useFormErrors()` em `shared/hooks/`: guarda os erros por campo,
  `focusFirst()` rola e foca o primeiro.
- Aplicar nas telas: `sales-page.tsx`, `products-page.tsx`, `receipts-page.tsx`, `supplies-page.tsx` (e
  `supply-action-form.tsx`), `cash-page.tsx`, `stock-page.tsx`. `noValidate` nos `<form>`; checagem local mínima
  (obrigatório, faixa) com a mesma mensagem que a API daria.

**Confirmação**
- **Reaproveitar** `shared/components/confirm-dialog.tsx` (já existe e já é usado nessas três telas para outras
  ações). Acrescentar só a prop `danger?: boolean` (botão de ação com `variant="destructive"`).
- Trocar os três `window.confirm` restantes (`sales-page.tsx:160`, `receipts-page.tsx:142`,
  `supply-history.tsx:110`) por um estado `confirming` + `<ConfirmDialog>`, como as outras ações das mesmas telas.

**Alvos e valor longo**
- Checkbox: `size-5` dentro de `label` com `min-h-6 min-w-6` (computador) e `min-h-11` no celular.
- `.money` em cartão: tirar o `nowrap` dentro de cartão estreito e usar `overflow-wrap:anywhere`; no cartão de
  KPI (spec 045) a fonte desce com `clamp()`.
