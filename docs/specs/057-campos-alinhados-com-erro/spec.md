# 057 — Campos lado a lado alinhados com mensagem de erro

Origem: print do dono em 07/12/2026 no formulário "Registrar venda": com "Preencha este campo." embaixo do Preço
unitário, o rótulo e a caixa desse campo subiram e ficaram desalinhados de Produto e Quantidade. A mensagem também
continuava lá com "100,31" já digitado.

## Antes

- As linhas de campos lado a lado alinhavam pela base (`items-end`): o campo que ganha a mensagem de erro embaixo
  fica mais alto e sobe o rótulo e a caixa.
- O mesmo arranjo estava em 7 linhas: itens e insumos da venda, itens e insumos da edição de venda, componentes,
  embalagem padrão e filamentos do produto.
- A mensagem de erro só sumia ao sair do campo, mesmo com o valor já corrigido.

## Agora

1. Essas linhas alinham pelo **topo**: rótulos na mesma altura e caixas na mesma altura, com ou sem mensagem de
   erro embaixo de um campo. O botão "Remover" desce a altura de um rótulo e fica na altura das caixas.
2. Enquanto a pessoa digita, a mensagem de erro **some assim que o valor fica válido**. Erro novo continua aparecendo
   só ao sair do campo (não marca vermelho no meio da digitação).

## Suposições

- Rótulo de uma linha só nessas linhas (curtos: "Quantidade", "Preço unitário (R$)", "Gramas").

## Fora do escopo

- Mostrar erro embaixo das quantidades de componentes, embalagem padrão, filamentos e edição de venda (hoje esses
  campos não têm erro por campo).
- O aviso "Preço zero" da prévia da venda.

## Aceitação

- **057-C1** Na linha de itens da venda, com erro no Preço unitário, os rótulos e as caixas ficam na mesma altura e o
  "Remover" na altura das caixas (768 e 1366 px); no celular, Quantidade e Preço lado a lado na mesma altura. Na
  linha de insumos, o "Remover" na altura da caixa.
- **057-C2** Erro corrigido some enquanto digita; valor inválido digitado não ganha erro antes de sair do campo.
