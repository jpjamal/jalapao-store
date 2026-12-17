# Importar da Shopee: pedidos, pagamentos e Ads

Telas **Importações** e **Ads e lucro**, no grupo Marketplaces, e **Recebimentos**, no grupo Loja. Especificações:
[063](specs/063-importacao-shopee/spec.md), [067](specs/067-recebido-quando-a-shopee-paga/spec.md) e
[068](specs/068-importacao-simples/spec.md).

## Rotina

| Quando | O que exportar na Shopee | Período |
|---|---|---|
| Todo dia | Pedidos → Meus Pedidos → aba Todos → Exportar (`Order.all….xlsx`) | do dia 1 do mês até hoje |
| Todo dia | Finanças → Meu Saldo → Exportar (`my_balance_transaction_report….xlsx`) | do dia 1 do mês anterior até hoje |
| Toda semana | Shopee Ads → Exportar Dados → **Dados Gerais de Anúncios** (`.csv`) | do dia 1 do mês até ontem |
| Toda semana | Shopee Ads → campanha **GMV Max da Loja** → Exportar Dados (`.csv`) | o mesmo período do anterior |
| Se recebe crédito grátis | Shopee Ads → Minha Conta → **Histórico de Transações** → Exportar (`…adwords_bill….csv`) | pode repetir dias |

A tela mostra o que enviar e, em **Onde baixar cada arquivo na Shopee**, o caminho de cada um. A Shopee só exporta Ads dos últimos 90 dias, então não deixe
passar três meses. Páginas da Shopee: [relatórios](https://ads.shopee.com.br/learn/faq/354/1509),
[GMV Max da Loja](https://ads.shopee.com.br/learn/faq/329/1672), [histórico de recargas](https://ads.shopee.com.br/learn/faq/340/2236) e
[limite de 90 dias](https://ads.shopee.com.br/learn/faq/111/426). Os caminhos dos pedidos e do balanço não estão em página oficial que tenhamos achado.

1. Em **Importações**, envie cada arquivo no seu bloco (**Pedidos**, **Balanço**, **Ads**); cada bloco mostra quando foi o último
   envio e recusa arquivo de outro tipo. Para mandar tudo junto, abra **Enviar tudo de uma vez**. Repetir um arquivo não conta nada
   duas vezes.
2. Veja **O que vai mudar** e clique em **Confirmar tudo**. Só nesse momento pedido, estoque e Caixa mudam. Cada grupo abre para ver
   ou desmarcar.
3. Se aparecer **Precisa de você**, responda: qual é o produto de um anúncio novo (uma vez só; com o SKU da loja no anúncio, nem isso:
   ver [SKU no anúncio](#sku-no-anúncio)) ou o que fazer com um pedido que não bate.

O relatório de Ads que cobre o período de outro toma o lugar dele. Por isso comece sempre no dia 1: o de 01 a 14 substitui o de
01 a 7. Se os períodos só se cruzam (01 a 10 e 05 a 15), o segundo é recusado. Termine em ontem, porque o relatório de hoje ainda
muda.

O pedido importado entra **a receber**. Ele vira recebido quando o balanço mostra que a Shopee pagou.

## Etiquetas em lote (spec 071)

Depois de confirmar os pedidos, na Shopee: Pedidos → Envio em massa → Organizar Postagem em Massa → Gerar Documentos → marque os
pedidos → **Apenas a Etiqueta de Envio**, opção térmica. Sai um zip com um `.txt`. Envie o zip em **Etiquetas dos pedidos**, no bloco
Pedidos, antes ou depois da planilha. O zip é aberto no navegador; cada etiqueta tem o número do pedido lido nela e vai para esse
pedido. Pedido que já tinha etiqueta fica com a de antes. A etiqueta de um pedido novo da planilha espera na tela, "O que vai
mudar" mostra "com etiqueta", e ela é guardada no **Confirmar tudo** (spec 072). A leitura às vezes troca letra por número
(S e 5, O e 0, I e L e 1, B e 8, Z e 2); o sistema aceita essas trocas quando só um pedido combina. Etiqueta sem pedido fica na
lista para você escolher o pedido novo ou digitar o número. Recarregar a página antes de confirmar pede o zip de novo: a
etiqueta, que tem o endereço do cliente, só é gravada no pedido que entrou. **Imprimir etiquetas** gera um PDF com todas. Limites: zip até 20 MB, só os `.txt` de dentro são lidos.

## Recebido é o que a Shopee pagou

O cliente receber a peça não é o dinheiro entrar. Quem diz que o dinheiro entrou é o **balanço** (spec 067):

- **Pago e a receber:** vira recebido, com a data e o valor do pagamento.
- **Já recebido com data ou valor diferente:** é acertado. A diferença de valor vai para o Caixa na data do pagamento e entra na taxa do
  pedido, então o lucro usa o valor real.
- **Marcado como recebido sem pagamento:** volta para A receber. Só é proposto se os balanços enviados cobrem todos os dias, da data do
  pedido até o recebimento.
- **Pagamento de pedido que não está na loja:** só é informado.

No balanço de 01/10 a 16/12/2026, a Shopee pagou R$ 0,49 a menos que a planilha de pedidos em quase todos. É a **Taxa de
Devolução Fácil Shopee**, que a planilha traz na coluna “Devolução Fácil Shopee”. Desde 17/12/2026 a importação lê essa coluna como
taxa, e o líquido previsto do pedido novo já sai certo. Pedido conferido antes disso continua conferido quando a única mudança é
essa taxa; o valor dele é acertado quando o balanço for confirmado.

Recebeu por engano? **Pedidos → Desfazer recebimento**. A tela **Recebimentos** mostra quanto falta receber, quanto já foi pago e quanto
entrou por mês.

## O que cada arquivo informa

- **Balanço:** pagamento de cada pedido, recargas de Ads pagas com o saldo e saques. Saque não mexe no Caixa: é o mesmo dinheiro indo
  para o banco. A soma das linhas precisa bater com o resumo do arquivo, senão ele é recusado. Nome de usuário e saldo não são guardados.
- **Pedidos:** preço cheio, comissão, taxa de serviço e situação. Líquido = subtotal − desconto da loja − comissão bruta − taxa de
  serviço bruta − taxa de transação − taxa de Devolução Fácil − frete de devolução. As colunas "líquida" da planilha não são usadas: mostram mais do que entra.
- **Dados Gerais:** gasto total, com a campanha da loja numa linha só.
- **GMV Max da Loja:** como o gasto dessa campanha se divide por anúncio. Sem ele, o total fica certo, mas parte do gasto aparece
  sem produto.

- **Histórico de Transações de Anúncios (extrato):** recargas pagas, recarga automática e crédito grátis. O balanço já
  traz as recargas pagas com o saldo, mas só o extrato mostra o crédito grátis: com ele, o Resultado do negócio abate o gasto
  pago com esse crédito (spec 073). O gasto dele serve de conferência: quem diz o gasto de cada anúncio são os relatórios.

Nome, telefone, CPF e endereço do comprador não são lidos nem guardados. O arquivo também não é guardado.

## SKU no anúncio

Escreva no anúncio da Shopee o SKU que o produto tem na loja (spec 064). O próximo pedido desse anúncio já chega com o produto certo.

- A lista do que escrever em cada anúncio, com botão de copiar, está em **Importações → Mais opções → Produtos dos anúncios → SKU na Shopee**.
- Na Shopee: Meus Produtos → Editar → Informações de Vendas. Cada variação tem o seu campo SKU
  ([ajuda da Shopee](https://help.shopee.com.br/portal/4/article/76405)).
- Kit: acrescente `x` e a quantidade. `SKU-DA-0002x2` tira 2 peças do `SKU-DA-0002` por item vendido.
- Anúncio que parece kit e não diz a quantidade não é ligado sozinho: o sistema pergunta.
- O produto que você escolheu, ou que veio das suas vendas, vale mais que o SKU. O SKU nunca troca uma ligação que já existe.
- O relatório de Ads não traz SKU. Anúncio sem nenhum pedido continua com a pergunta até a primeira venda.

## Número do pedido

Venda da Shopee ou do Mercado Livre não é salva sem o número do pedido, e o mesmo número não entra em duas vendas ativas. É por ele
que a importação reconhece uma venda digitada à mão, em vez de criar outra.

Pedido com vários itens precisa de todos na venda. Se faltar um, a conferência avisa: inclua o item em **Pedidos → Editar**, mantendo
o mesmo líquido, e responda de novo. O preço e a taxa de cada item vêm da planilha.

## Desde quando conta

Da primeira venda da Shopee cadastrada no sistema em diante. A data é fixada na primeira importação e aparece na tela. Pedido e
gasto de antes dela ficam de fora.

## Recarga, crédito e gasto

Recarregar não é gastar: o dinheiro vira **crédito** na Shopee. A despesa é o **gasto** dos relatórios.

- Os lançamentos de recarga continuam no Caixa, com a mesma data e valor.
- O sistema compara as recargas do balanço e do extrato com o Caixa (mesmo valor, até 3 dias de diferença). As que faltam entram no
  **Confirmar tudo**, na data de cada uma. Recarga lançada à mão é reconhecida, e a que está nos dois arquivos conta uma vez.
- Em **Importações → Mais opções → Recargas de Ads no Caixa**, escolha a categoria delas, depois de importar o primeiro relatório de Ads. A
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

Os arquivos viram `OrderRecord`, `BalanceRecord`, `AdsReportRecord` e `StatementRecord`
(`backend/apps/marketplaces/domain/records.py`). A API da Shopee só precisa
entregar esses mesmos registros a `services/imports.py`: a conferência, o estoque, o Caixa e os gráficos não mudam.
