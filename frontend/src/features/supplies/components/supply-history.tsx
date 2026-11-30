"use client";
import { useCallback, useEffect, useState } from "react";
import { useLoad } from "@/shared/hooks/use-api";
import { api } from "@/shared/api/client";
import { brl } from "@/shared/lib/format";
import { type SupplyMovement, type SupplyReceipt } from "@/features/supplies/types";
import { type Page } from "@/shared/api/types";
import { Card } from "@/shared/ui/card";
import { ConfirmDialog } from "@/shared/components/confirm-dialog";
import { PayDialogBody, PaySelectionBar, SelectBox } from "@/shared/components/pay-selection";
import { useSelection } from "@/shared/hooks/use-selection";
import { payInOrder } from "@/shared/lib/pay";
import { Pagination } from "@/shared/components/pagination";
import { ErrorMessage, Empty, ListSkeleton } from "@/shared/components/feedback";
import { useListQuery } from "@/shared/hooks/use-list-query";
import {
  ClearFilters, DateRange, FilterSelect, ListToolbar, SearchBox, SortSelect,
} from "@/shared/components/list-toolbar";
import { SortableTh } from "@/shared/components/sortable-th";
import { type SortColumn } from "@/shared/lib/list";
import { ListAction } from "@/shared/components/list-action";
import { DetailDialog, DetailList, RowTitle, rowOpen } from "@/shared/components/detail-dialog";
import { StatusBadge } from "@/shared/lib/status";

const today = () => new Date().toLocaleDateString("en-CA");
const receiptColumns: SortColumn[] = [
  { key: "occurred_on", label: "Data", kind: "date" },
  { key: "supply_name", label: "Insumo", kind: "text" },
  { key: "quantity", label: "Quantidade", kind: "number" },
  { key: "unit_cost", label: "Custo unitário", kind: "number" },
  { key: "total", label: "Total", kind: "number" },
  { key: "paid_at", label: "Pagamento", kind: "date" },
];
const movementColumns: SortColumn[] = [
  { key: "created_at", label: "Data", kind: "date" },
  { key: "supply__name", label: "Insumo", kind: "text" },
  { key: "delta", label: "Variação", kind: "number" },
  { key: "balance_after", label: "Saldo depois", kind: "number" },
];
// compra confirmada e ainda sem pagamento
const isPayable = (r: SupplyReceipt) => r.status === "confirmed" && !r.paid_at;
const dateBr = (iso: string) => iso.split("T")[0].split("-").reverse().join("/");

/* Segunda aba de Insumos: compras (pagar e cancelar) e o razão de todas as mudanças de saldo. */
export function SupplyHistory({ refreshKey, onChanged }: { refreshKey: number; onChanged: () => void }) {
  // cada lista tem a sua busca, filtros, ordem e página, no servidor (spec 027); só a última resposta entra
  // (spec 049). refreshKey: o cadastro mexeu no saldo (compra, baixa, ajuste) e esta aba recarrega ao abrir.
  const rq = useListQuery({ status: "", paid: "", date_from: "", date_to: "" });
  const mq = useListQuery({ direction: "", date_from: "", date_to: "" });
  const receiptsPath = `supply-receipts?${rq.queryString}`;
  const movementsPath = `supply-movements?${mq.queryString}`;
  const receiptsQuery = useLoad<Page<SupplyReceipt>>(`${receiptsPath}#${refreshKey}`, (signal) =>
    api<Page<SupplyReceipt>>(receiptsPath, { signal }),
  );
  const movementsQuery = useLoad<Page<SupplyMovement>>(`${movementsPath}#${refreshKey}`, (signal) =>
    api<Page<SupplyMovement>>(movementsPath, { signal }),
  );
  const receipts = receiptsQuery.data;
  const movements = movementsQuery.data;
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  // compras na janela de pagamento (uma ou várias); vazio = janela fechada (spec 028)
  const [paying, setPaying] = useState<SupplyReceipt[]>([]);
  const [viewing, setViewing] = useState<SupplyReceipt | null>(null);
  const [viewingMove, setViewingMove] = useState<SupplyMovement | null>(null);
  const [payError, setPayError] = useState("");

  const payable = (receipts?.results ?? []).filter(isPayable);
  const sel = useSelection(payable);

  const { reload: reloadReceipts } = receiptsQuery;
  const { reload: reloadMovements } = movementsQuery;
  const load = useCallback(() => {
    reloadReceipts();
    reloadMovements();
  }, [reloadReceipts, reloadMovements]);
  // o aviso fica no topo e a lista embaixo: depois de pagar, leva a tela até o aviso
  useEffect(() => {
    if (notice) document.getElementById("aviso-pagamento")?.scrollIntoView({ block: "center" });
  }, [notice]);

  async function pay() {
    if (!paying.length) return;
    setBusy(true);
    setPayError("");
    const r = await payInOrder(
      paying,
      (item) => api(`supply-receipts/${item.id}/pay`, { method: "POST", body: JSON.stringify({ occurred_on: today() }) }),
      (item) => `${item.quantity} × ${item.supply_name} (${brl(item.total)})`,
    );
    setBusy(false);
    if (r.paid.length) {
      setNotice(r.paid.length === 1 ? "Pagamento registrado: saiu do caixa uma vez." : `${r.paid.length} pagamentos registrados: uma saída no caixa para cada compra.`);
      sel.clear();
      load();
      onChanged();
    }
    setPaying(r.rest);
    setPayError(r.error);
  }

  // cancelar pede confirmação na janela da loja (spec 046)
  const [cancelling, setCancelling] = useState<SupplyReceipt | null>(null);
  const [cancelError, setCancelError] = useState("");
  function cancel(r: SupplyReceipt) {
    setCancelError("");
    setCancelling(r);
  }
  async function confirmCancel() {
    const r = cancelling;
    if (!r) return;
    setBusy(true);
    setCancelError("");
    setNotice("");
    try {
      await api(`supply-receipts/${r.id}/cancel`, { method: "POST", body: "{}" });
      setCancelling(null);
      setNotice("Compra cancelada e saldo ajustado.");
      load();
      onChanged();
    } catch (err) {
      setCancelError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function receiptActions(r: SupplyReceipt, text: boolean) {
    return (
      <>
        {isPayable(r) && (
          <ListAction showText={text} kind="pay" label={`Pagar ${brl(r.total)}`} variant="default" disabled={busy}
            onClick={() => { setPayError(""); setPaying([r]); }} />
        )}
        {r.status !== "cancelled" && (
          <ListAction showText={text} kind="cancel" label="Cancelar compra" disabled={busy} onClick={() => cancel(r)} />
        )}
      </>
    );
  }

  return (
    <>
      <ErrorMessage message={receiptsQuery.error || movementsQuery.error} />
      {notice && (
        <p id="aviso-pagamento" role="status" className="border border-[var(--success)] text-[var(--success)] rounded-md p-3 mb-4">
          {notice}
        </p>
      )}
      {viewing && (
        <DetailDialog
          title={viewing.supply_name}
          subtitle={`Compra de ${dateBr(viewing.occurred_on)}`}
          onClose={() => setViewing(null)}
          actions={receiptActions(viewing, true)}
        >
          <DetailList
            items={[
              ["Quantidade", String(viewing.quantity)],
              ["Custo unitário", brl(viewing.unit_cost)],
              ["Total", brl(viewing.total)],
              ["Fornecedor", viewing.supplier],
              ["Referência", viewing.reference],
              [
                "Pagamento",
                viewing.status === "cancelled" ? "Cancelada" : viewing.paid_at ? `Paga em ${dateBr(viewing.paid_at)}` : "A pagar",
              ],
              ["Resultado do negócio", viewing.counts_as_expense_snapshot ? "Conta como despesa" : "Não conta"],
              ["Observações", viewing.notes],
            ]}
          />
        </DetailDialog>
      )}
      {viewingMove && (
        <DetailDialog
          title={viewingMove.supply_name}
          subtitle={`Movimento de ${dateBr(viewingMove.created_at)}`}
          onClose={() => setViewingMove(null)}
        >
          <DetailList
            items={[
              ["Variação", viewingMove.delta > 0 ? `+${viewingMove.delta}` : String(viewingMove.delta)],
              ["Saldo depois", String(viewingMove.balance_after)],
              ["Motivo", viewingMove.reason],
            ]}
          />
        </DetailDialog>
      )}
      <ConfirmDialog
        open={!!cancelling}
        title="Cancelar compra?"
        confirmLabel="Cancelar compra"
        danger
        busy={busy}
        error={cancelError}
        onCancel={() => setCancelling(null)}
        onConfirm={confirmCancel}
      >
        <p>{cancelling ? `${cancelling.quantity} × ${cancelling.supply_name}` : ""}</p>
        <p className="mt-2 text-sm text-muted-foreground">
          O saldo volta ao que era antes{cancelling?.paid_at ? " e o pagamento é estornado no caixa" : ""}. O registro
          continua no histórico como cancelado.
        </p>
      </ConfirmDialog>
      <ConfirmDialog
        open={paying.length > 0}
        title={paying.length > 1 ? "Pagar compras?" : "Pagar compra?"}
        confirmLabel="Confirmar pagamento"
        busy={busy}
        error={payError}
        onConfirm={pay}
        onCancel={() => setPaying([])}
      >
        <PayDialogBody
          items={paying.map((r) => ({ id: r.id, label: `${r.quantity} × ${r.supply_name}`, total: r.total }))}
        />
      </ConfirmDialog>
      <Card className="mb-6">
        <h2>Compras de insumo</h2>
        <p className="text-sm text-muted-foreground mb-4">
          Compra entra no saldo na hora e fica a pagar. Compra lançada errada pode ser cancelada enquanto o
          insumo não tiver outra movimentação depois dela; o registro continua aqui como cancelado.
        </p>
        <ListToolbar activeCount={rq.activeFilterCount}>
          <SearchBox
            value={rq.search}
            onChange={rq.setSearch}
            placeholder="Insumo, fornecedor, referência ou observação…"
          />
          <FilterSelect
            label="Situação"
            value={rq.filters.status}
            onChange={(v) => rq.setFilter("status", v)}
            options={[["confirmed", "Confirmadas"], ["cancelled", "Canceladas"]]}
          />
          <FilterSelect
            label="Pagamento"
            value={rq.filters.paid}
            onChange={(v) => rq.setFilter("paid", v)}
            options={[["true", "Pagas"], ["false", "A pagar"]]}
          />
          <DateRange
            from={rq.filters.date_from}
            to={rq.filters.date_to}
            onFrom={(v) => rq.setFilter("date_from", v)}
            onTo={(v) => rq.setFilter("date_to", v)}
          />
          <SortSelect columns={receiptColumns} sort={rq.sort} onChange={rq.setSort} />
          <ClearFilters visible={rq.hasActiveFilters} onClick={rq.clear} />
        </ListToolbar>
        <PaySelectionBar
          count={sel.selected.length}
          total={sel.selected.reduce((acc, r) => acc + Number(r.total), 0)}
          busy={busy}
          onPay={() => { setPayError(""); setPaying(sel.selected); }}
          onClear={sel.clear}
        />
        {!receipts ? (
          <ListSkeleton label="Carregando compras…" />
        ) : !receipts.results.length ? (
          rq.hasActiveFilters ? <Empty onClear={rq.clear} /> : (
            <Empty>Nenhuma compra de insumo ainda. Use “Comprar” na lista de insumos.</Empty>
          )
        ) : (
          <div className="overflow-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>
                    <SelectBox
                      checked={sel.allChecked}
                      indeterminate={sel.someChecked}
                      onChange={sel.toggleAll}
                      label="Selecionar todas as compras a pagar desta lista"
                    />
                  </th>
                  <SortableTh label="Data" sortKey="occurred_on" sort={rq.sort} onSort={rq.toggleSort} />
                  <SortableTh label="Insumo / referência" sortKey="supply_name" sort={rq.sort} onSort={rq.toggleSort} />
                  <SortableTh label="Quantidade" sortKey="quantity" sort={rq.sort} onSort={rq.toggleSort} />
                  <SortableTh label="Custo unitário" sortKey="unit_cost" sort={rq.sort} onSort={rq.toggleSort} className="col-secondary" />
                  <SortableTh label="Total" sortKey="total" sort={rq.sort} onSort={rq.toggleSort} />
                  <SortableTh label="Pagamento" sortKey="paid_at" sort={rq.sort} onSort={rq.toggleSort} />
                  <th>
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {receipts.results.map((r) => (
                  <tr key={r.id} {...rowOpen(() => setViewing(r), r.status === "cancelled" ? "opacity-60" : "")}>
                    <td data-label="Selecionar">
                      {isPayable(r) && (
                        <SelectBox
                          checked={sel.has(r.id)}
                          onChange={() => sel.toggle(r.id)}
                          label={`Selecionar ${r.supply_name} para pagar`}
                        />
                      )}
                    </td>
                    <td data-label="Data">{dateBr(r.occurred_on)}</td>
                    <td data-role="title">
                      <RowTitle onOpen={() => setViewing(r)}>{r.supply_name}</RowTitle>
                      <div className="text-xs text-muted-foreground">
                        {[r.supplier, r.reference, r.notes].filter(Boolean).join(" · ")}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        Resultado do negócio: {r.counts_as_expense_snapshot ? "conta como despesa" : "não conta"}
                      </div>
                    </td>
                    <td data-label="Quantidade">{r.quantity}</td>
                    <td data-label="Custo unitário" className="money col-secondary">
                      {brl(r.unit_cost)}
                    </td>
                    <td data-label="Total" className="money">
                      {brl(r.total)}
                    </td>
                    <td data-label="Pagamento">
                      {r.status === "cancelled" ? (
                        <StatusBadge status="cancelled" />
                      ) : r.paid_at ? (
                        <StatusBadge status="paid" />
                      ) : (
                        <span className="inline-flex flex-wrap items-center gap-2">
                          <StatusBadge status="payable" />
                          <ListAction kind="pay" label={`Pagar ${brl(r.total)}`} disabled={busy}
                            onClick={() => { setPayError(""); setPaying([r]); }} />
                        </span>
                      )}
                    </td>
                    <td data-role="actions">
                      {r.status !== "cancelled" && (
                        <ListAction kind="cancel" label="Cancelar compra" disabled={busy}
                          onClick={() => cancel(r)} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination
          count={receipts?.count || 0}
          noun={["compra", "compras"]}
          page={rq.page}
          hasNext={!!receipts?.next}
          onPage={rq.setPage}
        />
      </Card>
      <Card>
        <h2>Movimentos do saldo</h2>
        <p className="text-sm text-muted-foreground mb-4">
          Todas as mudanças de saldo: compras, baixas, ajustes e cancelamentos. O histórico não é apagado.
        </p>
        <ListToolbar activeCount={mq.activeFilterCount}>
          <SearchBox value={mq.search} onChange={mq.setSearch} placeholder="Insumo ou motivo…" />
          <FilterSelect
            label="Tipo"
            value={mq.filters.direction}
            onChange={(v) => mq.setFilter("direction", v)}
            options={[["in", "Entradas"], ["out", "Saídas"]]}
          />
          <DateRange
            from={mq.filters.date_from}
            to={mq.filters.date_to}
            onFrom={(v) => mq.setFilter("date_from", v)}
            onTo={(v) => mq.setFilter("date_to", v)}
          />
          <SortSelect columns={movementColumns} sort={mq.sort} onChange={mq.setSort} />
          <ClearFilters visible={mq.hasActiveFilters} onClick={mq.clear} />
        </ListToolbar>
        {!movements ? (
          <ListSkeleton label="Carregando movimentos…" />
        ) : !movements.results.length ? (
          mq.hasActiveFilters ? <Empty onClear={mq.clear} /> : (
            <Empty>Nenhum movimento ainda. Compras, baixas e vendas aparecem aqui.</Empty>
          )
        ) : (
          <div className="overflow-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <SortableTh label="Data" sortKey="created_at" sort={mq.sort} onSort={mq.toggleSort} />
                  <SortableTh label="Insumo" sortKey="supply__name" sort={mq.sort} onSort={mq.toggleSort} />
                  <SortableTh label="Variação" sortKey="delta" sort={mq.sort} onSort={mq.toggleSort} />
                  <SortableTh label="Saldo depois" sortKey="balance_after" sort={mq.sort} onSort={mq.toggleSort} />
                  <th>Motivo</th>
                </tr>
              </thead>
              <tbody>
                {movements.results.map((m) => (
                  <tr key={m.id} {...rowOpen(() => setViewingMove(m))}>
                    <td data-label="Data">{dateBr(m.created_at)}</td>
                    <td data-role="title"><RowTitle onOpen={() => setViewingMove(m)}>{m.supply_name}</RowTitle></td>
                    <td data-label="Variação" className="money">
                      {m.delta > 0 ? `+${m.delta}` : m.delta}
                    </td>
                    <td data-label="Saldo depois" className="money">
                      {m.balance_after}
                    </td>
                    <td data-label="Motivo">{m.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination
          count={movements?.count || 0}
          noun={["movimento", "movimentos"]}
          page={mq.page}
          hasNext={!!movements?.next}
          onPage={mq.setPage}
        />
      </Card>
    </>
  );
}
