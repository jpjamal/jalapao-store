"use client";
import { brl } from "@/shared/lib/format";
import { DetailDialog, DetailList } from "@/shared/components/detail-dialog";
import { channels, type Sale } from "@/features/sales/types";
import { diaBr } from "@/features/sales/supply-kit";
import { saleStatus } from "@/features/sales/components/sales-list";

/* Janela de uma venda (separada da página na spec 049): valores, produtos e insumos, com as ações da página. */
export function SaleDetailDialog({
  sale,
  actions,
  onClose,
}: {
  sale: Sale;
  actions: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <DetailDialog
      title={`Venda de ${diaBr(sale.sold_on)}`}
      subtitle={sale.reference || "Sem referência"}
      onClose={onClose}
      actions={actions}
    >
      <DetailList
        items={[
          ["Canal", channels[sale.channel] || sale.channel],
          ["Registrada em", new Date(sale.created_at).toLocaleDateString("pt-BR")],
          ["Situação", saleStatus(sale)],
          ["Recebida em", sale.received_at ? new Date(sale.received_at).toLocaleDateString("pt-BR") : ""],
          ["Pedido importado", sale.external_id],
          ["Valor bruto", brl(sale.gross)],
          ["Desconto", Number(sale.discount) ? brl(sale.discount) : ""],
          ["Taxas da plataforma", Number(sale.platform_fee) ? brl(sale.platform_fee) : ""],
          ["Frete pago pela loja", Number(sale.shipping_cost) ? brl(sale.shipping_cost) : ""],
          ["Recarga de Ads retida", Number(sale.ads_withheld) ? brl(sale.ads_withheld) : ""],
          ["Valor líquido", brl(sale.net)],
          ["Custo das embalagens e insumos", Number(sale.supplies_cost) ? brl(sale.supplies_cost) : ""],
          ["Lucro", brl(sale.profit)],
          ["Etiqueta", sale.has_label ? sale.label_filename || "Salva na venda" : ""],
        ]}
      />
      <div>
        <h3>Produtos</h3>
        <ul className="text-sm">
          {sale.items.map((i) => (
            <li key={i.id}>{i.quantity}× {i.product_name} · {brl(i.unit_price)}</li>
          ))}
        </ul>
      </div>
      {!!sale.supplies?.length && (
        <div>
          <h3>Insumos usados</h3>
          <ul className="text-sm">
            {sale.supplies.map((u, n) => (
              <li key={n}>
                {u.taken}× {u.supply_name}
                {Number(u.cost_total) ? ` · ${brl(u.cost_total)}` : u.taken ? " · sem custo" : ""}
                {u.shortfall > 0 ? ` (faltou ${u.shortfall} de ${u.requested})` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}
    </DetailDialog>
  );
}
