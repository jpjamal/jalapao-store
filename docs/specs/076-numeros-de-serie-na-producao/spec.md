# 076 — Números de série gerados na produção, com etiqueta

## Por quê

Pedido do dono (18/12/2026): as peças 3D não têm número de série de fábrica. Para elas entrarem no mesmo controle da
spec 075, o sistema gera os números ao registrar a produção e imprime etiquetas para colar na peça ou na embalagem.

## Pesquisa (18/12/2026)

- Código EAN de prefixo 2 (uso interno, GS1) só pode ir em símbolo EAN/UPC, não em Code 128, e o número é da empresa
  ([GS1, RCN](https://www.gs1.org/docs/barcodes/GSCN-23-006-RCN.pdf)). Não há motivo para usar EAN aqui: a etiqueta é
  só para a loja ler.
- Etiqueta 2D (QR) carrega o número inteiro num quadrado pequeno e o leitor do Chrome no Android lê QR. A loja já gera
  QR sem biblioteca nova (spec 061). Por isso: **QR com o número de série**, e o número escrito embaixo.
- Etiqueta com o código do produto (SKU) separada não é necessária: o número de série já diz o produto, porque cada
  número gerado pertence a um produto só.

## O que muda

1. Ao registrar **produção** em Compras / produção, a opção **"Gerar números de série e etiquetas"** (marcada para
   produto 3D) cria um número por unidade: `<SKU>-<sequência de 4 dígitos>`, seguindo a última sequência do produto
   (`LUM-LUA-0001-0011` depois de `…-0010`).
2. Cada número gerado entra no histórico (spec 075) com o evento de entrada, ligado à produção.
3. Depois de registrar, abre a folha A4 de etiquetas para imprimir: QR do número, o número e o nome do produto, 3, 4 ou 5
   por linha (mesma folha da spec 061).
4. Na tela Números de série, dá para reimprimir a etiqueta de uma unidade gerada.
5. Na venda (spec 075), ler o QR da etiqueta liga a unidade ao pedido; se a etiqueta for de outro produto, recusa.
6. Cancelar a produção marca as unidades geradas e ainda não vendidas como "entrada cancelada" (histórico guardado).

## Critérios

- **076-C1** Produção de N unidades com a opção marcada cria N números `<SKU>-NNNN` em sequência, sem repetir, e o evento
  de entrada de cada um.
- **076-C2** Duas produções do mesmo produto continuam a sequência; produto diferente tem a sua própria.
- **076-C3** Sem a opção, ou em compra, nada é gerado.
- **076-C4** A folha de etiquetas tem um QR por número, que lido volta o número exato, com o número e o produto escritos.
- **076-C5** Cancelar a produção grava "entrada cancelada" nas unidades não vendidas; elas não podem ser vendidas depois.
- **076-C6** Ler a etiqueta na venda do produto certo grava a venda (075-C1); de outro produto, recusa (075-C4).

## Fora de escopo

Impressora térmica de etiqueta, etiqueta com código do produto, gerar número para compra de revenda.
