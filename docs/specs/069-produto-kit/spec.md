# 069 — Produto kit: um SKU que tira várias peças do estoque

Origem: o dono, em 17/12/2026. O anúncio do carregador Baseus 30W tem a variação "com cabo": cada venda leva 1 carregador e 1 cabo,
que já são produtos da loja. Hoje uma variação só pode ser ligada a um produto, e o `x2` (spec 064) só repete o mesmo. Ele escolheu o
produto kit em vez de juntar dois SKUs no campo da Shopee.

## Agora

1. Em **Produtos**, um produto pode ser **kit**: em vez de estoque próprio, ele tem uma lista de peças, cada uma um produto ativo da
   loja com a quantidade. Exemplo: "Carregador 30W Preto com cabo" = 1 `SKU-CB3-0010` + 1 `SKU-CBUTCT-0015`.
2. O kit tem nome, SKU automático, preço de venda e embalagem padrão próprios, como qualquer produto.
3. **Custo:** a soma do custo médio das peças, mostrado no cadastro e congelado na venda.
4. **Estoque:** o kit não recebe entrada. A tela mostra quantos kits dá para montar com o estoque das peças (a peça mais escassa
   manda).
5. **Venda:** o pedido mostra o kit, com o preço do kit. Do estoque saem as peças, cada uma ao seu custo médio.
6. **Cancelar ou editar** a venda devolve exatamente as peças que saíram, mesmo que a lista do kit tenha mudado depois.
7. Mudar a lista de peças vale para as próximas vendas; as antigas não mudam.
8. Kit não é peça de outro kit. Peça inativa ou sem estoque impede a venda com a mesma mensagem de hoje, dizendo qual peça falta.
9. Shopee: o SKU do kit vai na variação e liga sozinho, como os outros (spec 064). `SKU-KITx2` vale 2 kits.
10. Relatórios (lucro por produto, Ads por produto, mais vendidos) contam o kit como um produto.

## Suposições

- O SKU do kit segue a regra atual do SKU automático, a partir do nome.
- Kit não tem perfil de impressão 3D.

## Fora do escopo

- Kit montado com antecedência, com estoque próprio.
- Separar o preço do kit entre as peças.

## Aceitação

- **069-C1** Vender 1 kit tira 1 de cada peça do estoque e grava o custo como a soma dos custos médios.
- **069-C2** Cancelar devolve as mesmas peças e o mesmo custo, mesmo depois de a lista do kit mudar.
- **069-C3** Kit com peça sem estoque não é vendido; a mensagem diz qual peça falta. Nada sai pela metade.
- **069-C4** Kit não recebe entrada de estoque e não entra como peça de outro kit.
- **069-C5** A quantidade disponível do kit é a da peça mais escassa.
- **069-C6** Pedido da Shopee com o SKU do kit cria a venda com o kit e baixa as peças.
- **069-C7** Editar a quantidade do kit numa venda ajusta as peças na mesma proporção.
