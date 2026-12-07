# Plano

Só frontend.

- `globals.css`: `label` com `line-height: 1.5` explícito (o valor que já herdava) e `--label-offset` (altura do rótulo
  mais a margem dele).
- As 7 linhas: `items-end` → `items-start`; o botão "Remover" ganha `mt-(--label-offset)`, só a partir da largura em
  que ele fica na mesma linha das caixas (`md:` nos itens da venda e da edição, `sm:` nos filamentos, sempre nas linhas
  de insumos, componentes e embalagem).
- `form-errors.tsx`: `onInput` no formulário tira o erro do campo quando a checagem local passa.

## Ameaças

Nenhuma: só aparência e mensagem local.
