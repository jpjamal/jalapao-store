# Validação

## Critérios (07/12/2026)

| Critério | Prova | Resultado |
|---|---|---|
| 057-C1 | Medição com Playwright na cópia local, formulário Nova venda com o Preço unitário vazio e "Preencha este campo." à mostra, posições relativas à linha: 1366 e 768 px, rótulos em 0 e caixas e "Remover" em 27; 375 px, Quantidade e Preço com rótulo em 82 e caixa em 109 (Produto em cima, "Remover" embaixo, como antes). Linha de insumos: "Remover" na mesma altura da caixa nas três larguras. Recorte de 1366 px conferido a olho. | ok |
| 057-C2 | `form-errors.test.ts`: depois do envio com o campo vazio, digitar "Fone" tira o erro sem sair do campo; digitar um valor acima do teto não marca erro antes de sair. Playwright: "100.31" no Preço tira o `aria-invalid`. | ok |

## Checagens

- Frontend: `lint` 0 erros, `typecheck`, `test` 57/57 (1 novo), `build`; ponta a ponta 4/4.
- Backend: sem mudança.

## Não verificado

- As linhas de componentes, embalagem padrão e filamentos (formulário do produto) e as da edição de venda: usam a
  mesma regra, mas não foram medidas. Esses campos não mostram erro por campo hoje.
- Tema escuro (só muda cor).
- Produção.

## Percebi, mas não mexi

- No print do dono, o aviso "Preço zero" seguia com 100,31 no campo: o aviso vem da prévia calculada pela API e pode
  estar atrasado em relação à digitação. Não investigado.
- As quantidades de componentes, embalagem padrão, filamentos e da edição de venda não têm `data-field`: com valor
  inválido, a mensagem não aparece embaixo do campo.
- O Docker Desktop fechou sozinho duas vezes nesta máquina; subiu quando o dono abriu.
