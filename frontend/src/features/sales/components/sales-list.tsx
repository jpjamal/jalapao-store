"use client";
import { brl } from "@/shared/lib/format";
import { type Page } from "@/shared/api/types";
import { Card } from "@/shared/ui/card";
import { Empty, ListSkeleton } from "@/shared/components/feedback";
import { Pagination } from "@/shared/components/pagination";
import { type useListQuery } from "@/shared/hooks/use-list-query";
import {
  ClearFilters, FilterSelect, ListToolbar, SearchBox, SortSelect,
} from "@/shared/components/list-toolbar";
import { SortableTh } from "@/shared/components/sortable-th";
import { type SortColumn } from "@/shared/lib/list";
import { RowTitle, rowOpen } from "@/shared/components/detail-dialog";
import { channels, type Sale } from "@/features/sales/types";
import { diaBr } from "@/features/sales/supply-kit";
import { Button } from "@/shared/ui/button";
import { StatusBadge } from "@/shared/lib/status";
import { SalesPeriod } from "@/features/sales/components/sales-period";

/* Histórico de pedidos (separado da página na spec 049): busca, filtros, ordem, tabela e paginação. As ações de
   cada linha vêm da página, que também cuida das janelas (ver, corrigir, etiqueta, excluir). */

const saleColumns: SortColumn[] = [
  { key: "sold_on", label: "Data do pedido", kind: "date" },
  { key: "channel", label: "Canal", kind: "text" },
  { key: "gross", label: "Valor bruto", kind: "number" },
  { key: "net", label: "Valor líquido", kind: "number" },
  { key: "profit", label: "Lucro", kind: "number" },
  { key: "status", label: "Situação", kind: "text" },
];

export function saleStatus(s: Sale) {
  return s.status === "cancelled" ? "Cancelado" : s.received_at ? "Recebido" : "A receber";
}

export function SalesList({
  rows,
  q,
  onView,
  actions,
  onNew,
}: {
  rows: Page<Sale> | null;
  q: ReturnType<typeof useListQuery>;
  onView: (sale: Sale) => void;
  actions: (sale: Sale) => React.ReactNode;
  onNew: () => void;
}) {
  return (
    <Card>
      <h2>Histórico de pedidos</h2>
      <ListToolbar activeCount={q.activeFilterCount}>
        <SearchBox value={q.search} onChange={q.setSearch} placeholder="Referência, pedido ou produto…" />
        <FilterSelect label="Canal" value={q.filters.channel} onChange={(v) => q.setFilter("channel", v)}
          options={Object.entries(channels)} />
        <FilterSelect label="Situação" value={q.filters.status} onChange={(v) => q.setFilter("status", v)}
          options={[["confirmed", "Confirmados"], ["cancelled", "Cancelados"]]} />
        <FilterSelect label="Recebimento" value={q.filters.received} onChange={(v) => q.setFilter("received", v)}
          options={[["true", "Recebidos"], ["false", "A receber"]]} />
        <SalesPeriod periodo={q.filters.periodo} from={q.filters.date_from} to={q.filters.date_to}
          onChange={q.setFilters} />
        <SortSelect columns={saleColumns} sort={q.sort} onChange={q.setSort} />
        <ClearFilters visible={q.hasActiveFilters} onClick={q.clear} />
      </ListToolbar>
      {!rows ? (
        <ListSkeleton label="Carregando pedidos…" />
      ) : !rows.results.length ? (
        q.hasActiveFilters ? <Empty onClear={q.clear} /> : (
          <Empty action={<Button size="sm" onClick={onNew}>Registrar pedido</Button>}>
            Nenhum pedido ainda.
          </Empty>
        )
      ) : (
        <div className="overflow-auto">
          <table className="data-table titulo-primeiro">
            <thead>
              <tr>
                <SortableTh label="Data" sortKey="sold_on" sort={q.sort} onSort={q.toggleSort} />
                <th>Pedido</th>
                <SortableTh label="Canal" sortKey="channel" sort={q.sort} onSort={q.toggleSort} className="col-secondary" />
                <SortableTh label="Bruto / líquido" sortKey="gross" sort={q.sort} onSort={q.toggleSort} />
                <SortableTh label="Lucro" sortKey="profit" sort={q.sort} onSort={q.toggleSort} />
                <SortableTh label="Situação" sortKey="status" sort={q.sort} onSort={q.toggleSort} />
                <th><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.results.map((s) => (
                <tr key={s.id} {...rowOpen(() => onView(s))}>
                  <td data-label="Data" className="whitespace-nowrap">{diaBr(s.sold_on)}</td>
                  <td data-role="title">
                    <RowTitle onOpen={() => onView(s)}>{s.reference || "Sem referência"}</RowTitle>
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
                  <td data-label="Canal" className="col-secondary">{channels[s.channel] || s.channel}</td>
                  <td data-label="Bruto / líquido" className="money">
                    <div className="cell-stack">
                      {brl(s.gross)}
                      <Below label="Líquido" value={s.net} />
                    </div>
                  </td>
                  <td data-label="Lucro" className="money">
                    <div className="cell-stack">
                      {brl(s.profit)}
                      {s.profit_after_ads != null && (
                        <Below label="Após Ads ≈" value={s.profit_after_ads} />
                      )}
                    </div>
                  </td>
                  <td data-label="Situação"><StatusBadge label={saleStatus(s)}
                    status={s.status === "cancelled" ? "cancelled" : s.received_at ? "received" : "receivable"} /></td>
                  <td data-role="actions">
                    <div className="flex flex-wrap gap-2">{actions(s)}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination count={rows?.count || 0} noun={["pedido", "pedidos"]} page={q.page} hasNext={!!rows?.next}
        onPage={q.setPage} />
    </Card>
  );
}

/* Valor de apoio abaixo do principal. Rótulo na fonte estreita: na de números as colunas alargavam e os botões da linha
   quebravam em duas. */
function Below({ label, value }: { label: string; value: string }) {
  return (
    <p className="text-xs text-muted-foreground">
      <span className="font-[family-name:var(--font-display)]">{label}</span> {brl(value)}
    </p>
  );
}
