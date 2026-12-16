# 064 — Anúncio da Shopee reconhecido pelo SKU da loja

Origem: conversa com o dono em 16/12/2026, na primeira importação. Ele perguntou se a ligação entre anúncio e produto poderia ser
pelo SKU. Todo produto da loja já tem SKU; na Shopee, só 3 dos 19 anúncios traziam SKU nos pedidos, e um deles com o código errado.

## Agora

1. Ao importar pedidos, o anúncio ou variação ainda sem produto é ligado sozinho quando o SKU do pedido mais recente é o de um
   produto ativo da loja. Maiúsculas e espaços nas pontas não importam.
2. Kit: `SKU-DA-0002x2` quer dizer 2 unidades do `SKU-DA-0002` por item vendido. Sem o `x2`, vale 1 unidade.
3. Se o anúncio parece kit (a palavra "kit" ou "combo", ou um número de 2 para cima na variação) e o SKU não diz a quantidade, o
   sistema **pergunta**, já com o produto preenchido.
4. O que o dono escolheu e o que as vendas cadastradas mostraram valem mais que o SKU. O SKU nunca troca uma ligação que existe.
5. A tela mostra, em cada anúncio já ligado, **o SKU para colocar na Shopee** e como ele está lá no pedido mais recente: igual,
   faltando ou diferente. Um botão copia o código.

## Suposições

- O SKU vale como veio no pedido. Trocar o SKU na Shopee aparece aqui quando chega um pedido novo daquele anúncio.

## Fora do escopo

- Mudar o SKU na Shopee pelo sistema (depende da API).
- Anúncio que só tem gasto de Ads: o relatório de Ads não traz SKU, então a pergunta continua.

## Aceitação

- **064-C1** Pedido de anúncio novo com SKU da loja chega à conferência com o produto certo, sem pergunta. Nada baixa do estoque antes
  de o dono aplicar.
- **064-C2** SKU vazio, inexistente na loja ou de produto inativo não liga nada: o sistema pergunta.
- **064-C3** `SKUx2` liga com 2 unidades por item. Um SKU da loja que termine assim vale pelo código inteiro.
- **064-C4** Anúncio que parece kit, sem quantidade no SKU, não é ligado sozinho; a pergunta já vem com o produto do SKU.
- **064-C5** SKU não altera ligação existente, e a venda cadastrada vale mais que ele.
- **064-C6** A tela mostra o SKU para colocar na Shopee e a situação de cada anúncio ligado, e avisa quando o SKU de lá é de outro
  produto da loja.
- **064-C7** A lista de anúncios não faz uma consulta por anúncio.
