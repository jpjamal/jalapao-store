# Plano

Pré-requisito: spec 042 entregue. Usar o nome de campo que a 042 criar (abaixo chamado `sold_on`; se a 042 escolher
outro nome, seguir o dela).

**Backend**
- `sales/api/serializers.py`: `SaleInput.sold_on = DateField(required=False)` com validação de não futura;
  `ReceiveInput` (novo) com `received_on` opcional.
- `sales/services.py`:
  - `create_sale` grava `sold_on = data.get("sold_on") or timezone.localdate()` (o `sold_on` entra no hash da
    idempotência, que já é do `data` inteiro).
  - `receive_sale(*, sale_id, actor, received_on=None)`: valida não futura e `>= sale.sold_on`; o `CashEntry` usa
    `received_on`. `received_at` continua sendo a hora da ação.
  - Na correção de data da 042: recusar `sold_on` depois do dia local de `received_at`.
- `sales/api/views.py`: `receive` lê `ReceiveInput`.
- `integrations/services/mercado_livre/pedidos.py`: `importar` passa `sold_on` = dia local de
  `pedido["date_created"]` (ISO com fuso: `datetime.fromisoformat` + `timezone.localtime`). Vazio: hoje.
- `docs/openapi.yml` regerado.

**Frontend**
- `sales-page.tsx` (ou `sale-form.tsx`, se a spec 049 já tiver dividido a tela): campo **Data da venda**
  (`type="date"`, `max` hoje, padrão hoje).
- Janela de receber com **Recebido em** (`min` = data da venda, `max` hoje).

**Ameaças**
- Data informada pelo dono; o backend valida as duas pontas (futuro e ordem venda ≤ recebimento).
