# 065 — Plano

- Textos: troca manual, frase por frase, por causa do gênero. Sem biblioteca de tradução.
- `marketplaces/services/performance.py`: `sale_ads(sales)` devolve o Ads estimado por venda; `estimated_ads(orders)` passa a usá-la.
  Sem relatório geral no mês, a venda não entra no resultado.
- `SaleSerializer` ganha `ads_estimated` e `profit_after_ads`, só preenchidos na lista. `sales` importa `marketplaces` dentro da
  função, como `finance` já faz.
- Sem migração.

## Ameaças

- Trocar texto que o código procura (por exemplo, a descrição "Recebimento de venda" no Caixa): esses ficam como estão.
- Estimativa tratada como valor certo: sinal "≈" e explicação na tela.
