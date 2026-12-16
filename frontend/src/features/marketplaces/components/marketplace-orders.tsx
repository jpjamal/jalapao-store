"use client";
import { useState } from "react";
import { brl } from "@/shared/lib/format";
import { type Page } from "@/shared/api/types";
import { Card } from "@/shared/ui/card";
import { Empty, ErrorMessage, ListSkeleton } from "@/shared/components/feedback";
import { Pagination } from "@/shared/components/pagination";
import { DetailDialog, DetailList, RowTitle, rowOpen } from "@/shared/components/detail-dialog";
import { ClearFilters, FilterSelect, ListToolbar, SearchBox, SortSelect } from "@/shared/components/list-toolbar";
import { SortableTh } from "@/shared/components/sortable-th";
import { useApi } from "@/shared/hooks/use-api";
import { useListQuery } from "@/shared/hooks/use-list-query";
import { type SortColumn } from "@/shared/lib/list";
import { brlOu, dia } from "@/features/marketplaces/lib";
import { type MarketplaceOrder } from "@/features/marketplaces/types";

const columns: SortColumn[] = [
  { key: "ordered_at", label: "Data do pedido", kind: "date" },
  { key: "gross", label: "Preço cheio", kind: "number" },
  { key: "net", label: "Líquido", kind: "number" },
];
const STATUSES: [string, string][] = [
  ["unpaid", "Aguardando pagamento"], ["to_ship", "A enviar"], ["shipped", "Enviado"], ["delivered", "Entregue"],
  ["completed", "Concluído"], ["cancelled", "Cancelado"], ["returned", "Devolvido"], ["unknown", "Não reconhecida"],
];

/* Pedidos importados do período, com taxas e Ads de cada um (spec 063). O Ads por pedido é estimativa: a Shopee só informa o
   gasto por anúncio. */
export function MarketplaceOrders({ start, end, channel }: { start: string; end: string; channel: string }) {
  const q = useListQuery({ status: "" }, { pageSize: 20 });
  const period = new URLSearchParams({ date_from: start, date_to: end, ...(channel ? { channel } : {}) });
  const { data, error } = useApi<Page<MarketplaceOrder>>(`marketplace/orders?${q.queryString}&${period}`);
  const [open, setOpen] = useState<MarketplaceOrder | null>(null);
  return (
    <Card>
      <h2>Pedidos importados</h2>
      <p className="text-sm text-muted-foreground mb-4 max-w-[65ch]">
        O Ads de cada pedido é uma estimativa: gasto do anúncio no mês dividido pelas unidades vendidas no mês.
      </p>
      <ListToolbar activeCount={q.activeFilterCount}>
        <SearchBox value={q.search} onChange={q.setSearch} placeholder="Número do pedido ou anúncio…" />
        <FilterSelect label="Situação" value={q.filters.status} onChange={(v) => q.setFilter("status", v)} options={STATUSES}
          allLabel="Todas" />
        <SortSelect columns={columns} sort={q.sort} onChange={q.setSort} />
        <ClearFilters visible={q.hasActiveFilters} onClick={q.clear} />
      </ListToolbar>
      <ErrorMessage message={error} />
      {!data ? !error && <ListSkeleton label="Carregando pedidos…" /> : !data.results.length ? (
        q.hasActiveFilters ? <Empty onClear={q.clear} /> : <Empty>Nenhum pedido importado neste período.</Empty>
      ) : (
        <div className="overflow-auto">
          <table className="data-table">
            <thead>
              <tr>
                <SortableTh label="Pedido" sortKey="ordered_at" sort={q.sort} onSort={q.toggleSort} />
                <th className="col-secondary">Situação</th>
                <SortableTh label="Preço cheio" sortKey="gross" sort={q.sort} onSort={q.toggleSort} />
                <th>Taxas</th>
                <SortableTh label="Líquido" sortKey="net" sort={q.sort} onSort={q.toggleSort} />
                <th>Lucro da venda</th>
                <th>Ads estimado</th>
              </tr>
            </thead>
            <tbody>
              {data.results.map((o) => (
                <tr key={o.id} {...rowOpen(() => setOpen(o))}>
                  <td data-role="title">
                    <RowTitle onOpen={() => setOpen(o)}>{o.order_id}</RowTitle>
                    <p className="text-sm text-muted-foreground font-normal">{dia(o.ordered_on)}</p>
                    {o.lines.map((l, i) => (
                      <p key={i} className="text-xs text-muted-foreground font-normal max-w-[28rem]">
                        {l.quantity}× {l.title}{l.variation ? ` (${l.variation})` : ""}
                      </p>
                    ))}
                  </td>
                  <td data-label="Situação" className="col-secondary">{o.status_display}</td>
                  <td data-label="Preço cheio" className="money">{brl(o.gross)}</td>
                  <td data-label="Taxas" className="money">{brl(o.fees)}</td>
                  <td data-label="Líquido" className="money">{brl(o.net)}</td>
                  <td data-label="Lucro da venda" className="money">{o.sale_status === "confirmed" ? brlOu(o.profit) : "Sem venda"}</td>
                  <td data-label="Ads estimado" className="money">
                    <div className="cell-stack">
                      {brlOu(o.ads_estimated)}
                      {Number(o.ads_withheld) > 0 && (
                        <p className="text-sm text-muted-foreground">Retido {brl(o.ads_withheld as string)}</p>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination count={data?.count || 0} noun={["pedido", "pedidos"]} page={q.page} hasNext={!!data?.next} onPage={q.setPage} />
      {open && <OrderDetail o={open} onClose={() => setOpen(null)} />}
    </Card>
  );
}

function OrderDetail({ o, onClose }: { o: MarketplaceOrder; onClose: () => void }) {
  const nonzero = (v: string | null) => (Number(v) ? brl(v as string) : "");
  const counted = o.sale_status === "confirmed";
  const before = Number(o.profit) + Number(o.ads_withheld);
  return (
    <DetailDialog title={`Pedido ${o.order_id}`} subtitle={`${dia(o.ordered_on)} · ${o.status_display}`} onClose={onClose}>
      <ul className="text-sm">
        {o.lines.map((l, i) => <li key={i}>{l.quantity}× {l.title}{l.variation ? ` (${l.variation})` : ""}</li>)}
      </ul>
      {o.cancel_reason && <p className="text-sm text-muted-foreground">{o.cancel_reason}</p>}
      <div>
        <h3>O que a Shopee informou</h3>
        <DetailList items={[
          ["Preço cheio", brl(o.gross)],
          ["Desconto pago pela loja", nonzero(o.seller_discount)],
          ["Comissão", brl(o.commission)],
          ["Taxa de serviço", brl(o.service_fee)],
          ["Taxa de transação", nonzero(o.transaction_fee)],
          ["Frete de devolução", nonzero(o.return_shipping)],
          ["Líquido", brl(o.net)],
        ]} />
      </div>
      <div>
        <h3>Na sua loja</h3>
        {counted ? (
          <DetailList items={[
            ["Data da venda", o.sold_on && o.sold_on !== o.ordered_on ? dia(o.sold_on) : ""],
            ["Líquido da venda", brlOu(o.sale_net)],
            ["Recarga de Ads retida (real)", nonzero(o.ads_withheld)],
            ["Lucro da venda", brlOu(o.profit)],
            ["Ads estimado", brlOu(o.ads_estimated)],
            ["Lucro depois do Ads estimado", o.ads_estimated == null ? "—" : brl(before - Number(o.ads_estimated))],
          ]} />
        ) : <p className="text-sm">{o.sale ? "A venda deste pedido foi cancelada." : "Este pedido ainda não virou venda."}</p>}
      </div>
    </DetailDialog>
  );
}
