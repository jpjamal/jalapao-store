"use client";
import { brl } from "@/shared/lib/format";
import { type Page } from "@/shared/api/types";
import { Card } from "@/shared/ui/card";
import { Empty } from "@/shared/components/feedback";
import { Pagination } from "@/shared/components/pagination";
import { type useListQuery } from "@/shared/hooks/use-list-query";
import {
  ClearFilters, DateRange, FilterSelect, ListToolbar, SearchBox, SortSelect,
} from "@/shared/components/list-toolbar";
import { SortableTh } from "@/shared/components/sortable-th";
import { type SortColumn } from "@/shared/lib/list";
import { RowTitle, rowOpen } from "@/shared/components/detail-dialog";
import { channels, type Sale } from "@/features/sales/types";
import { diaBr } from "@/features/sales/supply-kit";

/* Histórico de vendas (separado da página na spec 049): busca, filtros, ordem, tabela e paginação. As ações de
   cada linha vêm da página, que também cuida das janelas (ver, corrigir, etiqueta, excluir). */

const saleColumns: SortColumn[] = [
  { key: "sold_on", label: "Data da venda", kind: "date" },
  { key: "channel", label: "Canal", kind: "text" },
  { key: "gross", label: "Valor bruto", kind: "number" },
  { key: "net", label: "Valor líquido", kind: "number" },
  { key: "profit", label: "Lucro", kind: "number" },
  { key: "status", label: "Situação", kind: "text" },
];

export function saleStatus(s: Sale) {
  return s.status === "cancelled" ? "Cancelada" : s.received_at ? "Recebida" : "A receber";
}

export function SalesList({
  rows,
  q,
  onView,
  actions,
}: {
  rows: Page<Sale> | null;
  q: ReturnType<typeof useListQuery>;
  onView: (sale: Sale) => void;
  actions: (sale: Sale) => React.ReactNode;
}) {
  return (
    <Card>
      <h2>Histórico de vendas</h2>
      <ListToolbar>
        <SearchBox value={q.search} onChange={q.setSearch} placeholder="Referência, pedido ou produto…" />
        <FilterSelect label="Canal" value={q.filters.channel} onChange={(v) => q.setFilter("channel", v)}
          options={Object.entries(channels)} />
        <FilterSelect label="Situação" value={q.filters.status} onChange={(v) => q.setFilter("status", v)}
          options={[["confirmed", "Confirmadas"], ["cancelled", "Canceladas"]]} />
        <FilterSelect label="Recebimento" value={q.filters.received} onChange={(v) => q.setFilter("received", v)}
          options={[["true", "Recebidas"], ["false", "A receber"]]} />
        <DateRange from={q.filters.date_from} to={q.filters.date_to}
          onFrom={(v) => q.setFilter("date_from", v)} onTo={(v) => q.setFilter("date_to", v)} />
        <SortSelect columns={saleColumns} sort={q.sort} onChange={q.setSort} />
        <ClearFilters visible={q.hasActiveFilters} onClick={q.clear} />
      </ListToolbar>
      {!rows ? (
        <p role="status">Carregando…</p>
      ) : !rows.results.length ? (
        <Empty>{q.hasActiveFilters ? "Nenhuma venda encontrada com esses filtros." : "Nenhuma venda registrada."}</Empty>
      ) : (
        <div className="overflow-auto">
          <table className="data-table">
            <thead>
              <tr>
                <SortableTh label="Venda" sortKey="sold_on" sort={q.sort} onSort={q.toggleSort} />
                <SortableTh label="Canal" sortKey="channel" sort={q.sort} onSort={q.toggleSort} />
                <SortableTh label="Bruto / líquido" sortKey="gross" sort={q.sort} onSort={q.toggleSort} />
                <SortableTh label="Lucro" sortKey="profit" sort={q.sort} onSort={q.toggleSort} />
                <SortableTh label="Situação" sortKey="status" sort={q.sort} onSort={q.toggleSort} />
                <th><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.results.map((s) => (
                <tr key={s.id} {...rowOpen(() => onView(s))}>
                  <td data-role="title">
                    <RowTitle onOpen={() => onView(s)}>
                      {diaBr(s.sold_on)} {s.reference && `· ${s.reference}`}
                    </RowTitle>
                    {s.items.map((i, n) => (
                      <p key={n} className="text-xs text-muted-foreground">{i.quantity}× {i.product_name}</p>
                    ))}
                    {(s.supplies || []).map((u, n) => (
                      <p key={`sup-${n}`} className="text-xs text-muted-foreground">
                        Insumo: {u.taken}× {u.supply_name}
                        {u.shortfall > 0 ? ` (faltou ${u.shortfall} de ${u.requested})` : ""}
                      </p>
                    ))}
                  </td>
                  <td data-label="Canal">{channels[s.channel] || s.channel}</td>
                  <td data-label="Bruto / líquido" className="money">
                    <div className="cell-stack">
                      {brl(s.gross)}
                      <p className="text-xs text-muted-foreground">Líquido {brl(s.net)}</p>
                    </div>
                  </td>
                  <td data-label="Lucro" className="money">{brl(s.profit)}</td>
                  <td data-label="Situação">{saleStatus(s)}</td>
                  <td data-role="actions">
                    <div className="flex flex-wrap gap-2">{actions(s)}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination count={rows?.count || 0} noun={["venda", "vendas"]} page={q.page} hasNext={!!rows?.next}
        onPage={q.setPage} />
    </Card>
  );
}
