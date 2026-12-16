# 067 — Recebido só quando a Shopee paga

Origem: o dono, em 16/12/2026. Ele marcava como recebido quando o cliente recebia a peça. Decisão dele: "vou querer que seja assim,
recebido só quando a Shopee paga", com "informações sobre quanto total a receber e quanto já foi pago, filtros por mês e gráficos".
Os pedidos marcados antes da hora voltam para A receber.

## O que o balanço real mostrou (01/10 a 16/12/2026)

- O arquivo "my_balance_transaction_report" (.xlsx) traz cada pagamento com data, hora, número do pedido e valor.
- 37 pedidos da loja pagos: 33 vieram com R$ 0,49 a menos que o líquido da planilha de pedidos e 1 com R$ 1,39. O arquivo não diz o motivo.
- 6 pedidos marcados como recebidos não têm pagamento. 3 pagamentos são de pedidos que não estão na loja.
- As 23 recargas de Ads são as mesmas do extrato, dia a dia.

## Balanço

1. **Importações** aceita o balanço. Enviar só guarda. Nome de usuário e saldo da conta não são guardados.
2. O resumo do arquivo (entrada e saída) precisa bater com a soma das linhas. Se não bater, o arquivo é recusado.
3. Repetir dias não conta nada duas vezes.
4. A recarga de Ads paga com o saldo entra na mesma lista do extrato, sem duplicar.
5. Saque não mexe no Caixa: é o mesmo dinheiro mudando de conta.

## Aplicar, sempre por comando do dono

6. **Pago e a receber:** vira recebido na data do pagamento, com o valor pago.
7. **Pago e já recebido, com data ou valor diferente:** passa a ter a data e o valor do pagamento. A diferença de valor vai para o
   Caixa na data do pagamento, e o lançamento do recebimento muda de data. O antes e o depois ficam no histórico do pedido.
8. **Recebido sem pagamento no balanço:** volta para A receber, e o valor sai do Caixa na data em que tinha entrado. Só vale para pedido
   cujo período, da data dele até o recebimento, está todo coberto por balanços enviados.
9. A diferença entre o líquido e o pago entra na taxa da plataforma, então o lucro usa o valor real.
10. A "recarga de Ads retida" de um pedido é zerada quando o pagamento ou o extrato mostra que ela não existiu.
11. Pedido com mais de uma linha no balanço: vale a soma, e a data é a da primeira.
12. Pagamento de pedido que não está na loja só é informado.

## Voltar para A receber

13. Todo pedido recebido pode voltar para A receber, pelo botão **Desfazer recebimento**, na lista e na janela do
    pedido. O Caixa ganha o estorno; nada é apagado.

## Tela Recebimentos

14. Menu Loja → **Recebimentos**, com filtro de mês do pedido e de canal.
15. Números: **A receber** (valor e quantidade), **Já pago** e **Entrou no mês** (pela data do pagamento).
16. A receber separado em: entregue, a caminho e outros.
17. Gráficos dos últimos 12 meses: pago e a receber por mês do pedido; e dinheiro que entrou por mês do pagamento. Com tabela.
18. Lista dos pedidos a receber, do mais antigo para o mais novo.

## Fora do escopo

Descobrir o motivo dos R$ 0,49; controlar o saldo da carteira Shopee e os saques; Mercado Livre.

## Aceitação

- **067-C1** O balanço é reconhecido pelo conteúdo; resumo que não bate, arquivo cortado ou sem coluna é recusado com mensagem.
- **067-C2** Enviar não muda pedido nem Caixa; repetir o arquivo não cria nada.
- **067-C3** Pedido a receber e pago vira recebido com data e valor do pagamento.
- **067-C4** Pedido já recebido é corrigido; o saldo do Caixa muda só pela diferença; o histórico guarda o antes.
- **067-C5** Recebido sem pagamento volta para A receber; fora do período coberto, nada é proposto.
- **067-C6** Aplicar duas vezes não repete nada.
- **067-C7** Receber, desfazer, receber de novo e cancelar deixam o Caixa com a conta certa.
- **067-C8** A receber + já pago = líquido de todos os pedidos confirmados do filtro.
- **067-C9** Sem permissão de pedido e de Caixa, aplicar e desfazer devolvem 403.
- **067-C10** Recarga que está no extrato e no balanço aparece uma vez só.
