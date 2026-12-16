# 063 — Importar pedidos e Ads da Shopee e ver o lucro depois dos Ads

Origem: conversa com o dono em 16/12/2026. Até aqui a venda da Shopee era digitada só com o líquido, e o gasto com Ads
aparecia apenas como recarga no Caixa. Ele quer enviar as planilhas da Shopee (pedidos todo dia, Ads toda semana), ter a
venda criada com taxas reais e estoque baixado, e ver quanto cada produto gasta de Ads. Sem perder nem mudar o que já está
registrado. A mesma base deve servir para a API da Shopee no futuro.

## Agora

### Importações (tela nova)

1. Uma tela recebe os quatro arquivos, um ou vários de uma vez, e reconhece cada um sozinha:
   - planilha de pedidos (`Order.all….xlsx`);
   - "Dados Gerais de Anúncios" (`.csv`): gasto da campanha da loja e de cada anúncio próprio;
   - "Dados do GMV Max da Loja" (`.csv`): como o gasto da campanha da loja se divide por anúncio;
   - "Histórico de Transações de Anúncios" (`.csv`): o extrato do crédito, com recargas pagas, recarga automática e crédito grátis.
2. Enviar o arquivo guarda os dados e mostra a **conferência**. Venda, estoque e caixa só mudam quando o dono aplica.
3. Cada pedido cai em uma situação, com a ação já sugerida quando não há dúvida:

| Situação | O que fazer |
|---|---|
| Novo | cria a venda e baixa o estoque (já marcado) |
| Já cadastrado, mesmo líquido | completa a venda com preço cheio e taxas (já marcado) |
| Já cadastrado, líquido diferente | o dono escolhe: recarga de Ads, usar a planilha ou manter o seu líquido |
| Parece uma venda sem número | o dono escolhe: é esta venda ou é outra |
| Cancelado na Shopee com venda confirmada | cancela a venda e devolve o estoque (já marcado) |
| Devolvido, aguardando pagamento, cancelado sem venda | só informa |
| Produto não identificado ou sem estoque | explica o que falta; o resto segue |

4. A planilha não traz o código do anúncio. O sistema aprende o produto pelas vendas já cadastradas e pergunta o que não
   souber, por anúncio e variação, com quantas unidades saem por item (a variação "2" do Dummy Aranha são 2 peças).

### A partir de quando conta

5. Só conta da **data da primeira venda da Shopee cadastrada** em diante. A data é fixada na primeira importação. Pedido
   anterior que não está cadastrado e relatório de Ads anterior são ignorados, com aviso.

### Ads e Caixa

6. A recarga de Ads é dinheiro que virou **crédito** na Shopee; a despesa é o **gasto** dos relatórios. Os lançamentos que já
   existem no Caixa ficam como estão e o saldo do Caixa não muda.
7. O dono diz qual categoria do Caixa é a das recargas. A partir daí ela deixa de contar no Resultado do negócio, e o gasto
   importado conta no lugar dela. Sem essa escolha, o Resultado continua como hoje.
8. A recarga automática que a Shopee tira do pedido (3% em alguns pedidos de outubro) vira um campo da venda, "Recarga de Ads
   retida". Ela continua fora do líquido, porque o dinheiro não entrou, e não é contada de novo como gasto.

### Extrato de Ads

11. O extrato segue a mesma data inicial: o que vem antes é ignorado, com aviso. Ele pode repetir dias já enviados.
12. Cada recarga paga é procurada no Caixa, na categoria das recargas: mesmo valor, até 3 dias de diferença, um lançamento para
    cada recarga. As que faltam aparecem na tela e o dono lança com um botão. Sem o botão, o Caixa não muda.
13. Com o extrato do período, "parece recarga de Ads" só é sugerido se houve recarga automática até 3 dias depois de o pedido ser
    concluído. Sem extrato, vale a suposição dos 3%.
14. O gasto continua vindo dos relatórios, que dizem o anúncio. O extrato dá o crédito: recargas + automática + grátis − gasto.

### Ads e lucro (tela nova)

9. Por período e marketplace: faturamento, taxas, gasto com Ads, lucro depois dos Ads, para onde foi o dinheiro, evolução por
   mês, resultado por produto e lista de pedidos com taxas e Ads de cada um.
10. Crédito de Ads: recargas, recarga automática, crédito grátis, gasto e saldo.

## Como os valores são calculados

- **Líquido do pedido** = subtotal − desconto pago pela loja − comissão bruta − taxa de serviço bruta − taxa de transação −
  frete de devolução. As colunas "líquida" não servem: descontam um incentivo da própria Shopee e mostram mais do que entra.
  Conferido em 57 de 75 vendas, iguais no centavo ao valor que o dono digitou.
- **Ads por produto** = anúncio próprio + parte dele na campanha da loja. Anúncio com várias cores aparece como uma linha só,
  com os produtos dentro: a Shopee não informa o gasto de cada cor.
- **Ads por pedido**: a Shopee não informa. Mostra o valor retido (real) e, à parte, uma **estimativa**: gasto do anúncio no
  mês ÷ unidades vendidas no mês.
- **Lucro antes dos Ads** = lucro da venda + recarga retida. **Lucro depois dos Ads** = lucro antes − gasto com Ads.

## Suposições

- Descontos pagos pela loja, taxa de transação e frete de devolução vieram zerados nas cinco planilhas. Entram na conta, e o
  pedido que tiver algum mostra um aviso para conferir com o extrato.
- "Parece recarga de Ads" é quando falta de 3% a 3% + R$ 0,50 do preço. É sugestão; quem decide é o dono.
- A data da venda nova é a do pedido. Ela entra "a receber", com a embalagem padrão do produto.
- Se o relatório de Ads foi gerado antes de o último dia terminar, a tela pede para exportar de novo.
- O preço sugerido na venda digitada (spec 059) passa a ser o preço cheio. Venda da Shopee digitada à mão precisa da taxa.

## Fora do escopo

API da Shopee (depende de CNPJ; a leitura do arquivo fica separada para a API entrar no lugar dela), marcar venda como
recebida pela planilha, devolução parcial automática, anúncio que vende vários produtos num item só, planilhas do Mercado Livre.

## Aceitação

- **063-C1** Os três arquivos são reconhecidos pelo conteúdo. Arquivo errado, incompleto, grande demais ou de outra loja é
  recusado com uma mensagem clara, sem gravar nada.
- **063-C2** Nenhum dado do comprador (nome, usuário, telefone, CPF, endereço, observação) é lido, gravado ou registrado em log.
- **063-C3** O líquido segue a regra acima, e em pedido com vários itens a taxa conta uma vez só.
- **063-C4** Pedido novo cria uma venda com taxa real, estoque e embalagem baixados, sem lançamento no Caixa. Enviar ou aplicar
  de novo não cria outra venda nem baixa estoque de novo.
- **063-C5** Completar uma venda existente não muda líquido, lucro, estoque nem caixa, e o antes e depois fica no histórico.
- **063-C6** Líquido diferente só muda por escolha do dono. "Usar a planilha" em venda recebida lança a diferença no Caixa.
- **063-C7** Venda sem número parecida com o pedido nunca é duplicada sem o dono responder. Vale para todo pedido parecido com ela,
  não só para o mais parecido, e para a venda registrada com a tela aberta.
- **063-C8** Pedido cancelado, devolvido ou não pago nunca vira venda. Cancelado depois de importado cancela a venda pelo botão,
  inclusive a que o dono refez com o mesmo número.
- **063-C9** O produto vem das vendas já feitas ou do dono, e a variação pode valer mais de uma unidade.
- **063-C10** Planilha mais antiga não volta a situação de um pedido.
- **063-C11** Pedido novo e relatório anteriores à data inicial são ignorados, com aviso.
- **063-C12** Relatório de Ads que cobre um período já importado substitui o anterior; sobreposição parcial é recusada; o mesmo
  arquivo não conta duas vezes.
- **063-C13** A soma do Ads por produto mais o que não tem produto dá o total, no centavo. Período que corta um relatório é
  dividido por dia e marcado como estimativa. Dia sem relatório aparece como lacuna. Relatório detalhado que cruza dois gerais só
  reparte o gasto, não muda o total deles.
- **063-C14** No Resultado do negócio o Ads conta uma vez só, conforme os itens 6 a 8. A categoria das recargas só pode ser
  escolhida depois do primeiro relatório de dados gerais.
- **063-C15** Faturamento = descontos + taxas + frete + custo + embalagens + Ads + lucro depois dos Ads, no centavo.
- **063-C16** Cada ação exige a permissão do que ela faz (venda, estoque, insumo, caixa).
- **063-C17** As telas funcionam em 360 px, por teclado, nos dois temas, e todo gráfico tem tabela.
- **063-C19** O extrato é reconhecido pelo conteúdo. Enviar de novo, ou enviar outro que repete dias, não conta nenhuma recarga duas
  vezes, e duas recargas iguais no mesmo dia continuam sendo duas. O nome de usuário da loja não é guardado. Linha que o sistema não
  conhece aparece no aviso.
- **063-C20** Nada anterior à data inicial do extrato entra na conta nem é cobrado no Caixa.
- **063-C21** Recarga que falta no Caixa só é lançada por comando do dono, na data e no valor do extrato, e repetir o comando não lança
  outra. Exige permissão de lançar no Caixa.
- **063-C22** Com extrato do período, pedido concluído sem recarga automática até 3 dias depois não é sugerido como recarga de Ads.
- **063-C23** Ads e lucro de cada produto aparecem lado a lado, na mesma escala, e o prejuízo é escrito, não só colorido.
- **063-C24** A Visão geral mostra a conta do lucro real até o Resultado do negócio, com os Ads separados, e ela fecha no centavo.
- **063-C25** A tela Importações diz quais arquivos enviar e, de cada um, onde baixar na Shopee, o período, o nome do arquivo e para que
  serve. A ajuda já vem aberta enquanto nenhum arquivo foi enviado; depois, fica recolhida.
- **063-C18** Venda da Shopee ou do Mercado Livre não é registrada nem corrigida sem o número do pedido, e o mesmo número não entra
  em duas vendas ativas. Nos outros canais a referência continua opcional. Venda antiga sem número pede o número na próxima
  correção, ou o recebe ao ser ligada ao pedido na importação.
