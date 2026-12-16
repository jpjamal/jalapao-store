# Importar da Shopee: pedidos e Ads

Telas **Importações** e **Ads e lucro**, no grupo Marketplaces. Especificação em
[063](specs/063-importacao-shopee/spec.md).

## Rotina

| Quando | O que exportar na Shopee | Período |
|---|---|---|
| Todo dia | Pedidos → Meus Pedidos → aba Todos → Exportar (`Order.all….xlsx`) | do dia 1 do mês até hoje |
| Toda semana | Shopee Ads → Exportar Dados → **Dados Gerais de Anúncios** (`.csv`) | do dia 1 do mês até ontem |
| Toda semana | Shopee Ads → campanha **GMV Max da Loja** → Exportar Dados (`.csv`) | o mesmo período do anterior |
| Toda semana | Shopee Ads → Minha Conta → **Histórico de Transações** → Exportar (`…adwords_bill….csv`) | pode repetir dias |

A tela tem a mesma lista em **Quais arquivos enviar e onde baixar**. A Shopee só exporta Ads dos últimos 90 dias, então não deixe
passar três meses. Páginas da Shopee: [relatórios](https://ads.shopee.com.br/learn/faq/354/1509),
[GMV Max da Loja](https://ads.shopee.com.br/learn/faq/329/1672), [histórico de recargas](https://ads.shopee.com.br/learn/faq/340/2236) e
[limite de 90 dias](https://ads.shopee.com.br/learn/faq/111/426). O caminho dos pedidos não está em página oficial que tenhamos achado.

1. Em **Importações**, envie os arquivos, todos juntos se quiser. Repetir um arquivo não conta nada duas vezes.
2. Se aparecer um anúncio novo, diga qual é o produto da loja e quantas unidades saem por item. É uma vez só.
3. Confira os pedidos e clique em **Aplicar**. Só nesse momento a venda é criada e o estoque baixa.

O relatório de Ads que cobre o período de outro toma o lugar dele. Por isso comece sempre no dia 1: o de 01 a 14 substitui o de
01 a 7. Se os períodos só se cruzam (01 a 10 e 05 a 15), o segundo é recusado. Termine em ontem, porque o relatório de hoje ainda
muda.

A venda importada entra **a receber**. Quando o dinheiro cair, marque como recebida em Vendas, como sempre.

## O que cada arquivo informa

- **Pedidos:** preço cheio, comissão, taxa de serviço e situação. Líquido = subtotal − desconto da loja − comissão bruta − taxa de
  serviço bruta − taxa de transação − frete de devolução. As colunas "líquida" da planilha não são usadas: mostram mais do que entra.
- **Dados Gerais:** gasto total, com a campanha da loja numa linha só.
- **GMV Max da Loja:** como o gasto dessa campanha se divide por anúncio. Sem ele, o total fica certo, mas parte do gasto aparece
  sem produto.

- **Histórico de Transações de Anúncios (extrato):** recargas pagas, recarga automática e crédito grátis. É o que mostra se falta
  recarga no Caixa. O gasto dele serve de conferência: quem diz o gasto de cada anúncio são os relatórios.

Nome, telefone, CPF e endereço do comprador não são lidos nem guardados. O arquivo também não é guardado.

## Número do pedido

Venda da Shopee ou do Mercado Livre não é salva sem o número do pedido, e o mesmo número não entra em duas vendas ativas. É por ele
que a importação reconhece uma venda digitada à mão, em vez de criar outra.

Pedido com vários itens precisa de todos na venda. Se faltar um, a conferência avisa: inclua o item em **Vendas → Editar**, mantendo
o mesmo líquido, e aplique de novo. O preço e a taxa de cada item vêm da planilha.

## Desde quando conta

Da primeira venda da Shopee cadastrada no sistema em diante. A data é fixada na primeira importação e aparece na tela. Pedido e
gasto de antes dela ficam de fora.

## Recarga, crédito e gasto

Recarregar não é gastar: o dinheiro vira **crédito** na Shopee. A despesa é o **gasto** dos relatórios.

- Os lançamentos de recarga continuam no Caixa, com a mesma data e valor.
- O quadro **Recargas de Ads do extrato**, em Importações, compara o extrato com o Caixa (mesmo valor, até 3 dias de diferença) e
  lista o que falta. **Lançar** cria as saídas na data de cada recarga. Recarga lançada à mão é reconhecida e não se repete.
- Em **Importações → Recargas de Ads no Caixa**, escolha a categoria delas, depois de importar o primeiro relatório de Ads. A
  partir daí o Resultado do negócio usa o gasto dos relatórios no lugar das recargas, para não contar duas vezes. Ver
  [caixa](caixa.md).
- A recarga automática que a Shopee tira de um pedido fica na venda, em **Recarga de Ads retida**. Com extrato, a conferência só a
  sugere se houve recarga automática até 3 dias depois de o pedido ser concluído.
- O quadro **Crédito de Ads** mostra recargas + automática + grátis − gasto. Com extrato desde a data inicial, sem buraco, os
  créditos saem dele; sem extrato, do Caixa e das vendas. O crédito que já havia antes da data inicial não entra.
- O gasto pago com crédito grátis também conta como gasto: os relatórios não separam.

## Limites

- A Shopee não informa o Ads de cada pedido nem de cada cor. Por pedido, o valor é **estimado** (gasto do anúncio no mês ÷
  unidades vendidas no mês). Cores do mesmo anúncio aparecem numa linha só.
- Venda da Shopee digitada à mão precisa da taxa: o preço sugerido passou a ser o preço cheio.
- Devolução parcial não é ajustada sozinha. Se uma devolução aprovada for desfeita depois, registre a venda à mão, com o número
  do pedido.

## Para a API, no futuro

Os arquivos viram `OrderRecord`, `AdsReportRecord` e `StatementRecord` (`backend/apps/marketplaces/domain/records.py`). A API da Shopee só precisa
entregar esses mesmos registros a `services/imports.py`: a conferência, o estoque, o Caixa e os gráficos não mudam.
