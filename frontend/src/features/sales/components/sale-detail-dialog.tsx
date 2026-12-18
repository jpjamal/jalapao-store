"use client";
import { brl } from "@/shared/lib/format";
import { DetailDialog, DetailList } from "@/shared/components/detail-dialog";
import { channels, type Sale } from "@/features/sales/types";
import { diaBr } from "@/features/sales/supply-kit";
import { saleStatus } from "@/features/sales/components/sales-list";
import { SaleSerials } from "@/features/sales/components/sale-serials";

/* a recarga retida já saiu do líquido: sem dizer isso, lucro menos Ads não daria o lucro após Ads */
const adsText = (sale: Sale) =>
  `${brl(sale.ads_estimated ?? 0)}${Number(sale.ads_withheld) ? ` (a recarga de ${brl(sale.ads_withheld)} acima já conta)` : ""}`;

/* Janela de uma venda (separada da página na spec 049): valores, produtos e insumos, com as ações da página. */
export function SaleDetailDialog({
  sale,
  actions,
  onClose,
  onChange,
}: {
  sale: Sale;
  actions: React.ReactNode;
  onClose: () => void;
  /* pedido atualizado depois de ler um número de série (spec 075) */
  onChange?: (sale: Sale) => void;
}) {
  return (
    <DetailDialog
      title={`Pedido de ${diaBr(sale.sold_on)}`}
      subtitle={sale.reference || "Sem referência"}
      onClose={onClose}
      actions={actions}
    >
      <DetailList
        items={[
          ["Canal", channels[sale.channel] || sale.channel],
          ["Registrado em", new Date(sale.created_at).toLocaleDateString("pt-BR")],
          ["Situação", saleStatus(sale)],
          ["Recebido em", sale.received_on ? diaBr(sale.received_on) : ""],
          ["Pedido no marketplace", sale.external_id],
          ["Valor bruto", brl(sale.gross)],
          ["Desconto", Number(sale.discount) ? brl(sale.discount) : ""],
          ["Taxas da plataforma", Number(sale.platform_fee) ? brl(sale.platform_fee) : ""],
          ["Frete pago pela loja", Number(sale.shipping_cost) ? brl(sale.shipping_cost) : ""],
          ["Recarga de Ads retida", Number(sale.ads_withheld) ? brl(sale.ads_withheld) : ""],
          ["Valor líquido", brl(sale.net)],
          ["Custo dos produtos", brl(sale.cost_total)],
          ["Custo das embalagens e insumos", Number(sale.supplies_cost) ? brl(sale.supplies_cost) : ""],
          ["Lucro", brl(sale.profit)],
          ["Ads estimado", sale.ads_estimated == null ? "" : adsText(sale)],
          ["Lucro após Ads (estimado)", sale.profit_after_ads == null ? "" : brl(sale.profit_after_ads)],
          ["Etiqueta", sale.has_label ? sale.label_filename || "Salva no pedido" : ""],
        ]}
      />
      <div>
        <h3>Produtos</h3>
        <ul className="item-list compacta text-sm">
          {sale.items.map((i) => (
            <li key={i.id}>{i.quantity}× {i.product_name} · {brl(i.unit_price)}</li>
          ))}
        </ul>
      </div>
      {onChange && <SaleSerials sale={sale} onChange={onChange} />}
      {!!sale.supplies?.length && (
        <div>
          <h3>Insumos usados</h3>
          <ul className="item-list compacta text-sm">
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
