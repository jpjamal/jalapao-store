# 067 — Plano

- `sales.Sale.received_on`: dia em que o dinheiro entrou. Migração preenche a partir do lançamento do Caixa.
- `sales/services.py`: `undo_receipt()` e `settle_sale()`. Segundo recebimento do mesmo pedido fica ligado a uma revisão, como as correções.
- `sales/receivables.py`: totais e meses. `GET /sales/receivables/`, `POST /sales/{id}/undo-receive/`.
- `marketplaces/infrastructure/shopee/balance_file.py`: leitor. `domain/records.py`: `BalanceRecord`, `PaymentRow`.
- `marketplaces.OrderPayment`: pagamento por pedido, único por canal, hora, pedido, tipo e valor.
- `marketplaces/services/payments.py`: diagnóstico e aplicação. `GET` e `POST /marketplace/payments/`. O servidor refaz o diagnóstico
  com o pedido travado; se mudou desde a tela, recusa aquele pedido.
- Recargas do balanço entram em `AdsCredit` com a mesma regra de posição do extrato.

## Ameaças

| Risco | Controle |
|---|---|
| Arquivo editado aumenta o Caixa | soma conferida com o resumo; nada é aplicado sem o dono |
| Reenvio ou clique duplo | unicidade no banco e diagnóstico refeito com trava |
| Dado pessoal no balanço | o leitor só devolve as colunas usadas; nome de usuário nunca sai dele |
| Planilha maliciosa | mesmos limites de tamanho e linhas da planilha de pedidos |
