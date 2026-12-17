# 072 — Etiquetas junto com os pedidos

## Por quê

Na 071 a etiqueta só achava o pedido depois de ele ser confirmado, e a leitura da etiqueta às vezes troca letra por número
(em 17/12/2026 leu `…F9QSCWT` para o pedido `…F9Q5CWT`). Com isso a etiqueta do pedido novo caía em "sem pedido" e o dono
tinha de digitar o número. O dono quer enviar a planilha e o zip de etiquetas juntos e confirmar uma vez só.

## O que muda

1. No bloco Pedidos, as etiquetas podem ser enviadas antes ou depois da planilha, antes de confirmar.
2. Etiqueta de pedido que já está na loja é guardada na hora, como na 071.
3. Etiqueta de pedido novo da planilha fica esperando na tela, ligada a ele. Em "O que vai mudar", cada pedido novo mostra
   "com etiqueta" ou "sem etiqueta".
4. Confirmar tudo cria os pedidos e em seguida guarda a etiqueta de cada um.
5. O número lido é comparado tolerando as trocas comuns da leitura: S e 5, O e 0, I e L e 1, B e 8, Z e 2. Só liga a
   etiqueta quando exatamente um pedido combina; a etiqueta guardada leva o número do pedido, não o lido.
6. Se a leitura falhar ou não combinar com nenhum pedido, o dono escolhe o pedido numa lista dos pedidos novos ainda sem
   etiqueta, ou digita o número.

## Critérios

- **072-C1** Número lido com uma troca comum (S por 5 e as outras do item 5) acha o pedido, no servidor e na tela.
- **072-C2** Se a troca faz o número combinar com dois pedidos, nada é guardado e o dono escolhe.
- **072-C3** Etiqueta de pedido novo da planilha espera e é guardada no pedido ao confirmar, sem digitar nada.
- **072-C4** "O que vai mudar" diz quais pedidos novos têm etiqueta, quando alguma etiqueta foi enviada.
- **072-C5** Etiqueta sem pedido pode ir para um pedido novo escolhido na lista.

## Suposições

- A etiqueta que espera fica só na tela, não no servidor: ela tem o endereço do cliente, e só é guardada a do pedido que
  entrou. Recarregar a página antes de confirmar pede o zip de novo.

## Fora de escopo

- Ler o número sem o OCR (o ZPL da Shopee é imagem; ver spec 071).
