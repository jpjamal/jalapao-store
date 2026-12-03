# 056 — Lucro real por produto no painel

Origem: pergunta do dono em 03/12/2026 sobre o gráfico "Produtos mais vendidos" do painel (spec 045). O lucro de cada
venda já desconta embalagens e outros insumos, desconto, frete e taxa do marketplace, mas o gráfico calculava o lucro
do **item** (preço × quantidade − custo do produto) e avisava "antes de taxas, frete e embalagens". Conferido em
produção: Luminaria Onepiece GOMU Media mostrava R$ 35,74 por venda, e o lucro de cada venda era R$ 34,40 (embalagem
de R$ 1,34).

## Agora

1. O lucro de cada produto no gráfico vem do **lucro gravado na venda**:
   - venda de um produto só: o lucro do produto é o lucro da venda, exato;
   - venda com vários produtos: os custos da venda que não são de um item (desconto, taxa, frete, insumos) são
     divididos entre os itens na proporção do valor de cada um (preço × quantidade). A soma dos itens fecha com o
     lucro da venda, centavo por centavo (o resto do arredondamento vai para o último item).
2. O faturamento do produto continua sendo preço × quantidade (o que o cliente pagou pelo item).
3. A nota do gráfico passa a dizer "Lucro depois de taxas, frete e embalagens da venda; em venda com vários produtos,
   esses custos são divididos pelo valor de cada item."

## Suposições

- Rateio pelo valor do item é a regra mais simples que fecha com a venda; o dono aprovou em 03/12/2026.
- Venda com valor zero em todos os itens (brinde): os custos se dividem em partes iguais.

## Fora do escopo

- Mudar como a venda calcula o próprio lucro.
- Gravar o rateio no banco: é conta de leitura, feita na hora.

## Aceitação

- **056-C1** Regra pura: venda de um item devolve o lucro da venda; venda de vários itens divide os custos da venda
  pelo valor de cada um e a soma fecha com o lucro da venda; itens de valor zero dividem em partes iguais.
- **056-C2** `top_products` (e a API do painel) devolve o lucro rateado; a soma dos lucros dos produtos do período é
  igual à soma do lucro das vendas que entram (confirmadas, não excluídas, na data da venda).
- **056-C3** A nota do gráfico diz o novo critério.
