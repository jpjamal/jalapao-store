# 065 — "Vendas" vira "Pedidos", e o lucro após Ads na lista

Origem: conversa com o dono em 16/12/2026, depois da primeira importação da Shopee. Ele quer o mesmo nome dos marketplaces, porque uma
venda da loja é um pedido de lá. Na mesma conversa, estranhou o lucro da lista: lucro tem de ter tudo descontado, e faltam os Ads.

## Agora

### Nome

1. O registro que hoje se chama **venda** passa a se chamar **pedido** em todas as telas, botões, avisos e mensagens de erro: menu
   Pedidos, Novo pedido, Editar pedido, Cancelar pedido. Vale também para o que é vendido fora de marketplace.
2. Continua **venda** o que fala de vender: preço de venda, canal de venda, ritmo de venda, última venda (preço sugerido), unidades
   vendidas, "Vendas por canal" e "por mês" (faturamento e unidades) e os textos das calculadoras e dos insumos.
3. Em Importações, que compara os dois lados, o texto diz **na Shopee** ou **na sua loja**.
4. Os dados não mudam. O endereço da tela continua `/vendas`, para não quebrar atalhos. Os textos gravados no histórico do Caixa e do
   estoque ("Venda recebida", "Correção de venda") ficam como estão.

### Lucro após Ads

5. A lista mostra, abaixo do lucro, **Após Ads ≈ R$**. Conta: lucro + recarga de Ads retida no pedido − Ads estimado.
6. O Ads estimado é o mesmo da tela Ads e lucro (spec 063): gasto do anúncio no mês ÷ unidades vendidas no mês × unidades do pedido.
7. Só aparece em pedido de marketplace confirmado, em mês com relatório de Ads. Mês sem relatório não mostra zero: não mostra nada.
   A tabela de pedidos importados segue a mesma regra, com traço.
8. Os detalhes do pedido mostram a conta inteira: líquido, custo dos produtos, embalagens, lucro, Ads estimado e lucro após Ads.

## Suposições

- O valor é estimativa, por isso o "≈". A Shopee não informa o gasto por pedido.
- Ordenar a coluna continua usando o lucro gravado.

## Fora do escopo

Mudar nomes no código, no banco ou na API; ratear despesas do mês por pedido.

## Aceitação

- **065-C1** Nenhuma tela chama o registro de venda, fora os casos dos itens 2 e 4.
- **065-C2** As mensagens de erro do servidor sobre o registro dizem pedido.
- **065-C3** A lista traz o Ads estimado e o lucro após Ads, iguais aos da tela Ads e lucro para o mesmo pedido.
- **065-C4** Sem relatório do mês, fora de marketplace ou cancelado: sem valor, nunca zero.
- **065-C5** A soma dos Ads estimados dos pedidos do mês fecha com o gasto dos anúncios que venderam, com diferença de centavos.
- **065-C6** A lista não faz uma consulta por pedido.
