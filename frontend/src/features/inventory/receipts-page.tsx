"use client";
import { MAX_AMOUNT } from "@/shared/lib/money";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useApi, useLoad } from "@/shared/hooks/use-api";
import { api } from "@/shared/api/client";
import { brl } from "@/shared/lib/format";
import { type Page } from "@/shared/api/types";
import { type Product } from "@/features/catalog/types";
import { allProducts } from "@/features/catalog/api";
import { Card } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Field } from "@/shared/components/fields";
import { Empty, ErrorMessage, ListSkeleton } from "@/shared/components/feedback";
import { ProductPicker } from "@/features/catalog/components/product-picker";
import { FormActions } from "@/shared/components/form-actions";
import { ConfirmDialog } from "@/shared/components/confirm-dialog";
import { DetailDialog, DetailList, RowTitle, rowOpen } from "@/shared/components/detail-dialog";
import { PayDialogBody, PaySelectionBar, SelectBox } from "@/shared/components/pay-selection";
import { useSelection } from "@/shared/hooks/use-selection";
import { payInOrder } from "@/shared/lib/pay";
import { PageHeader } from "@/shared/components/page-header";
import { Pagination } from "@/shared/components/pagination";
import { useListQuery } from "@/shared/hooks/use-list-query";
import {
  ClearFilters, DateRange, FilterSelect, ListToolbar, SearchBox, SortSelect,
} from "@/shared/components/list-toolbar";
import { SortableTh } from "@/shared/components/sortable-th";
import { type SortColumn } from "@/shared/lib/list";
import { ListAction } from "@/shared/components/list-action";
import { StatusBadge } from "@/shared/lib/status";
import { FormErrorsProvider, useFormErrors } from "@/shared/components/form-errors";
import { Select } from "@/shared/ui/select";
import { Printer } from "lucide-react";
import { folhaSeriaisHtml, imprimirFolha } from "@/features/tools/lib/etiquetas-qr";
import { composition, linhaInsumo } from "@/features/inventory/production";

type Receipt = {
  id: string;
  product_name: string;
  kind: string;
  quantity: number;
  unit_cost: string;
  total: string;
  occurred_on: string;
  supplier: string;
  reference: string;
  notes: string;
  paid_at: string | null;
  status: string;
  /* insumos que a produção tirou do estoque (spec 041) */
  supply_lines?: { supply: string; supply_name: string; unit: string; requested: number; taken: number }[];
  /* números de série gerados nesta produção (spec 076) */
  serials?: string[];
};

// compra confirmada e ainda sem pagamento (produção não gera saída; cancelada não se paga)
const isPayable = (r: Receipt) => r.kind === "purchase" && r.status === "confirmed" && !r.paid_at;
const today = () => new Date().toLocaleDateString("en-CA");
const receiptColumns: SortColumn[] = [
  { key: "occurred_on", label: "Data", kind: "date" },
  { key: "product_name", label: "Produto", kind: "text" },
  { key: "quantity", label: "Quantidade", kind: "number" },
  { key: "unit_cost", label: "Custo unitário", kind: "number" },
  { key: "total", label: "Total", kind: "number" },
  { key: "paid_at", label: "Pagamento", kind: "date" },
];

const NO_PRODUCTS: Product[] = [];

// o endereço não muda enquanto a tela está aberta: nada a assinar
const semAssinatura = () => () => {};

export default function Receipts() {
  const form = useFormErrors();
  // busca, filtros, ordem e página do histórico, no servidor (spec 027); só a última resposta entra (spec 049)
  const q = useListQuery({ kind: "", status: "", paid: "", date_from: "", date_to: "" });
  const productsQuery = useLoad<Product[]>("products:all", (signal) => allProducts(signal));
  const rowsQuery = useApi<Page<Receipt>>(`receipts?${q.queryString}`);
  const products = productsQuery.data ?? NO_PRODUCTS;
  const rows = rowsQuery.data;
  // atalho da janela do produto (spec 051): ?nova=1&produto=<id>&origem=producao|compra abre o formulário preenchido.
  // O endereço é lido depois de montar; enquanto a pessoa não mexe, os campos seguem o link.
  const search = useSyncExternalStore(semAssinatura, () => window.location.search, () => "");
  const link = new URLSearchParams(search);
  const [openState, setOpen] = useState<boolean | null>(null);
  const open = openState ?? link.get("nova") === "1";
  const [kindState, setKind] = useState<string | null>(null);
  const kind = kindState ?? (link.get("origem") === "producao" ? "production" : "purchase");
  const [productIdState, setProductId] = useState<string | null>(null);
  const productId = productIdState ?? (link.get("produto") || "");
  const [costState, setCost] = useState<string | null>(null);
  const cost = costState ?? (products.find((p) => p.id === productId)?.cost_price || "");
  const [quantityState, setQuantity] = useState<string | null>(null);
  // a quantidade também vem do link (spec 055: "Registrar como produção" no Ajustar inventário)
  const quantity = quantityState ?? (Number(link.get("quantidade")) > 0 ? String(Number(link.get("quantidade"))) : "1");
  // produção dá baixa no filamento e nos componentes da peça (spec 041)
  const [consume, setConsume] = useState(true);
  // chave da tentativa (idempotência): uma nova a cada entrada registrada
  const [key, setKey] = useState(() => crypto.randomUUID());
  const willUse = kind === "production" ? composition(products.find((p) => p.id === productId), Number(quantity)) : [];
  // números de série e etiquetas da produção (spec 076): já marcado para peça com insumos (impressa em 3D)
  const [serialsState, setSerials] = useState<boolean | null>(null);
  const makeSerials = kind === "production" && (serialsState ?? willUse.length > 0);
  // etiquetas da última produção, para imprimir (a aba de impressão precisa sair do toque no botão)
  const [toPrint, setToPrint] = useState<{ serials: string[]; product: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  // compras na janela de pagamento (uma ou várias); vazio = janela fechada (spec 028)
  const [paying, setPaying] = useState<Receipt[]>([]);
  const [viewing, setViewing] = useState<Receipt | null>(null);
  const [payError, setPayError] = useState("");
  const { reload: loadProducts } = productsQuery;
  const { reload: loadRows } = rowsQuery;
  // o aviso fica no topo e a lista embaixo: depois de pagar, leva a tela até o aviso
  useEffect(() => {
    if (notice) document.getElementById("aviso-pagamento")?.scrollIntoView({ block: "center" });
  }, [notice]);
  const payable = (rows?.results ?? []).filter(isPayable);
  const sel = useSelection(payable);
  const load = useCallback(() => {
    loadProducts();
    loadRows();
  }, [loadProducts, loadRows]);
  async function confirmPay() {
    if (!paying.length) return;
    setBusy(true);
    setPayError("");
    const r = await payInOrder(
      paying,
      (item) => api(`receipts/${item.id}/pay`, { method: "POST", body: JSON.stringify({ occurred_on: today() }) }),
      (item) => `${item.quantity} × ${item.product_name} (${brl(item.total)})`,
    );
    setBusy(false);
    if (r.paid.length) {
      setNotice(r.paid.length === 1 ? "Compra paga. Saída registrada no caixa uma única vez." : `${r.paid.length} compras pagas. Uma saída no caixa para cada uma.`);
      sel.clear();
      load();
    }
    setPaying(r.rest);
    setPayError(r.error);
  }
  // cancelar pede confirmação na janela da loja (spec 046)
  const [cancelling, setCancelling] = useState<Receipt | null>(null);
  const [cancelError, setCancelError] = useState("");
  function cancel(r: Receipt) {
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
      await api(`receipts/${r.id}/cancel`, { method: "POST", body: "{}" });
      setCancelling(null);
      setNotice("Entrada cancelada e estoque ajustado.");
      load();
    } catch (e) {
      setCancelError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function receiptActions(r: Receipt, text: boolean) {
    return (
      <>
        {isPayable(r) && (
          <ListAction
            showText={text}
            kind="pay"
            label={`Pagar ${brl(r.total)}`}
            variant="default"
            disabled={busy}
            onClick={() => { setPayError(""); setPaying([r]); }}
          />
        )}
        {r.status !== "cancelled" && (
          <ListAction showText={text} kind="cancel" label="Cancelar entrada" disabled={busy} onClick={() => cancel(r)} />
        )}
      </>
    );
  }
  return (
    <>
      <PageHeader
        title="Compras e produção"
        description="Compras e produções que entram no estoque."
        howItWorks={<>
          <p>Cada entrada guarda seu próprio custo e atualiza a média do estoque. O histórico dos pedidos é preservado.</p>
          <p>Um registro por produto. Use a mesma referência para itens da mesma compra. Entrada lançada errada pode ser cancelada enquanto o produto não tiver outra movimentação depois dela; o registro continua aqui como cancelado. Depois disso, corrija pelos ajustes de estoque.</p>
        </>}
        actions={
          // formulário por botão, como em Vendas e Produtos (spec 051): a lista aparece primeiro
          <Button aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Fechar formulário" : "Nova entrada"}</Button>
        }
      />
      <ErrorMessage message={error || productsQuery.error || rowsQuery.error} />
      {notice && (
        <p id="aviso-pagamento" role="status" className="text-success mb-4">
          {notice}
        </p>
      )}
      {toPrint && (
        <Card className="mb-5">
          <p className="mb-3">
            {toPrint.serials.length} número{toPrint.serials.length > 1 ? "s" : ""} de série gerado{toPrint.serials.length > 1 ? "s" : ""}: {toPrint.serials[0]}
            {toPrint.serials.length > 1 ? ` a ${toPrint.serials[toPrint.serials.length - 1]}` : ""}. Imprima e cole uma etiqueta em cada peça.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button onClick={() => {
              const problem = imprimirFolha(folhaSeriaisHtml({
                itens: toPrint.serials.map((serial) => ({ serial, produto: toPrint.product })), colunas: 4,
              }));
              if (problem) setError(problem);
            }}>
              <Printer aria-hidden /> Imprimir etiquetas
            </Button>
            <Button variant="outline" onClick={() => setToPrint(null)}>Fechar</Button>
          </div>
        </Card>
      )}
      {open && <Card className="mb-5">
        <h2>Nova entrada de estoque</h2>
        <FormErrorsProvider errors={form.errors}>
<form {...form.formProps}
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            setNotice("");
            const formEl = e.currentTarget;
            const data = new FormData(formEl);
            try {
              const saved = await api<Receipt>("receipts", {
                method: "POST",
                body: JSON.stringify({
                  ...Object.fromEntries(data),
                  idempotency_key: key,
                  quantity: Number(quantity),
                  consume_supplies: consume,
                  generate_serials: makeSerials,
                }),
              });
              formEl.reset();
              setProductId("");
              setCost("");
              setQuantity("1");
              setConsume(true);
              setSerials(null);
              setKey(crypto.randomUUID());
              setToPrint(saved.serials?.length ? { serials: saved.serials, product: saved.product_name } : null);
              const used = saved.supply_lines || [];
              const faltou = used.filter((l) => l.taken < l.requested);
              setNotice(
                "Entrada registrada. Quantidade e custo médio atualizados; o caixa não foi movimentado." +
                  (used.length
                    ? ` Saiu dos insumos: ${used.map((l) => linhaInsumo({ amount: l.taken, unit: l.unit, name: l.supply_name })).join(", ")}.`
                    : "") +
                  (faltou.length
                    ? ` Faltou saldo: ${faltou.map((l) => `${l.supply_name} (faltaram ${(l.requested - l.taken).toLocaleString("pt-BR")}${l.unit === "g" ? " g" : ""})`).join(", ")}. Confira o estoque em Insumos.`
                    : ""),
              );
              load();
            } catch (err) {
              setError(form.report(err));
            } finally {
              setBusy(false);
            }
          }}
        >
          <fieldset disabled={busy} className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label htmlFor="kind">Origem</label>
              <Select
                id="kind"
                name="kind"
                value={kind}
                onChange={(e) => setKind(e.target.value)}
              >
                <option value="purchase">Compra de produto</option>
                <option value="production">Produção própria / 3D</option>
              </Select>
            </div>
            <div className="md:col-span-2">
              <label htmlFor="product_id">Produto</label>
              <ProductPicker
                id="product_id"
                name="product_id"
                required
                products={products.filter((p) => !p.is_kit)}
                value={productId}
                onChange={(id, p) => {
                  setProductId(id);
                  setCost(p?.cost_price || "");
                }}
              />
            </div>
            <div>
              <label htmlFor="quantity">Quantidade</label>
              <Input
                id="quantity"
                name="quantity"
                type="number"
                min="1"
                max="1000000"
                step="1"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="unit_cost">Custo por unidade (R$)</label>
              <Input
                id="unit_cost"
                name="unit_cost"
                type="number"
                min="0"
                step="0.01"
                  max={MAX_AMOUNT}
                required
                value={cost}
                onChange={(e) => setCost(e.target.value)}
              />
            </div>
            <Field
              name="occurred_on"
              label="Data da entrada"
              type="date"
              value={today()}
              max={today()}
              required
            />
            <Field
              name="supplier"
              label="Fornecedor / responsável (opcional)"
              maxLength={200}
            />
            <Field
              name="reference"
              label="Nota / lote / referência (opcional)"
              maxLength={100}
            />
            <Field name="notes" label="Observação (opcional)" maxLength={500} />
          </fieldset>
          <p className="my-4 font-semibold">
            Total da entrada: {brl(Number(cost) * Number(quantity))}
          </p>
          {willUse.length > 0 && (
            <div className="border rounded-md p-3 mb-4 text-sm">
              <label className="flex items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  checked={consume}
                  onChange={(e) => setConsume(e.target.checked)}
                  disabled={busy}
                />
                Dar baixa nos insumos da peça
              </label>
              <p className="text-muted-foreground mt-1">
                {consume
                  ? `Vai sair do estoque de insumos: ${willUse.map(linhaInsumo).join(", ")}.`
                  : "Nada sai dos insumos. Use assim só para peças que já estavam prontas, cujo material já saiu do estoque."}
              </p>
            </div>
          )}
          {kind === "production" && (
            <div className="border rounded-md p-3 mb-4 text-sm">
              <label className="flex items-center gap-2 font-semibold">
                <input type="checkbox" checked={makeSerials} onChange={(e) => setSerials(e.target.checked)} disabled={busy} />
                Gerar números de série e etiquetas
              </label>
              <p className="text-muted-foreground mt-1">
                {makeSerials
                  ? `Cada unidade ganha um número (${products.find((p) => p.id === productId)?.sku || "SKU"}-0001, -0002…) com etiqueta QR para colar na peça. Na venda, ler a etiqueta já diz o produto e a unidade.`
                  : "Sem número de série: as unidades entram só na quantidade."}
              </p>
            </div>
          )}
          <p className="text-sm text-muted-foreground mb-4">
            Confira o custo sugerido pelo cadastro e informe o valor real deste
            lote.{" "}
            {kind === "purchase"
              ? "Inclua no custo os gastos de aquisição que quiser atribuir ao produto. Após registrar, marque a compra como paga quando houver a saída do dinheiro."
              : "Informe o custo de produzir cada unidade. Materiais e energia já pagos não devem ser lançados novamente no caixa."}{" "}
            A data é informativa: a média muda no momento do registro.
          </p>
          <FormActions>
            <Button disabled={busy || !key || !products.length}>
              {busy ? "Registrando…" : "Registrar entrada"}
            </Button>
          </FormActions>
        </form>
</FormErrorsProvider>
      </Card>}
      {viewing && (
        <DetailDialog
          title={viewing.product_name}
          subtitle={`${viewing.kind === "purchase" ? "Compra" : "Produção"} de ${viewing.occurred_on.split("-").reverse().join("/")}`}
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
                viewing.status === "cancelled"
                  ? "Cancelada"
                  : viewing.kind === "production"
                    ? "Sem saída automática"
                    : viewing.paid_at
                      ? `Paga em ${viewing.paid_at.slice(0, 10).split("-").reverse().join("/")}`
                      : "A pagar",
              ],
              ["Observações", viewing.notes],
              [
                "Insumos usados",
                (viewing.supply_lines || [])
                  .map(
                    (l) =>
                      linhaInsumo({ amount: l.taken, unit: l.unit, name: l.supply_name }) +
                      (l.taken < l.requested
                        ? ` (faltaram ${(l.requested - l.taken).toLocaleString("pt-BR")}${l.unit === "g" ? " g" : ""})`
                        : ""),
                  )
                  .join(", "),
              ],
              [
                "Números de série",
                viewing.serials?.length
                  ? `${viewing.serials[0]}${viewing.serials.length > 1 ? ` a ${viewing.serials[viewing.serials.length - 1]}` : ""}`
                  : "",
              ],
            ]}
          />
          {!!viewing.serials?.length && viewing.status !== "cancelled" && (
            <Button className="mt-4" variant="outline" onClick={() => {
              const problem = imprimirFolha(folhaSeriaisHtml({
                itens: (viewing.serials || []).map((serial) => ({ serial, produto: viewing.product_name })), colunas: 4,
              }));
              if (problem) setError(problem);
            }}>
              <Printer aria-hidden /> Reimprimir etiquetas
            </Button>
          )}
        </DetailDialog>
      )}
      <ConfirmDialog
        open={!!cancelling}
        title={cancelling?.kind === "production" ? "Cancelar produção?" : "Cancelar compra?"}
        confirmLabel={cancelling?.kind === "production" ? "Cancelar produção" : "Cancelar compra"}
        danger
        busy={busy}
        error={cancelError}
        onCancel={() => setCancelling(null)}
        onConfirm={confirmCancel}
      >
        <p>{cancelling ? `${cancelling.quantity} × ${cancelling.product_name}` : ""}</p>
        <p className="mt-2 text-sm text-muted-foreground">
          O estoque volta ao que era antes
          {cancelling?.supply_lines?.some((l) => l.taken > 0) ? ", os insumos usados voltam ao saldo" : ""}
          {cancelling?.paid_at ? " e o pagamento é estornado no caixa" : ""}. O registro continua no histórico como
          cancelado.
        </p>
      </ConfirmDialog>
      <ConfirmDialog
        open={paying.length > 0}
        title={paying.length > 1 ? "Pagar compras?" : "Pagar compra?"}
        confirmLabel="Confirmar pagamento"
        busy={busy}
        error={payError}
        onConfirm={confirmPay}
        onCancel={() => setPaying([])}
      >
        <PayDialogBody
          items={paying.map((r) => ({ id: r.id, label: `${r.quantity} × ${r.product_name}`, total: r.total }))}
        />
      </ConfirmDialog>
      <Card>
        <h2>Histórico de entradas</h2>
        <ListToolbar activeCount={q.activeFilterCount}>
          <SearchBox
            value={q.search}
            onChange={q.setSearch}
            placeholder="Produto, fornecedor, referência ou observação…"
          />
          <FilterSelect
            label="Origem"
            value={q.filters.kind}
            onChange={(v) => q.setFilter("kind", v)}
            options={[["purchase", "Compra"], ["production", "Produção"]]}
          />
          <FilterSelect
            label="Situação"
            value={q.filters.status}
            onChange={(v) => q.setFilter("status", v)}
            options={[["confirmed", "Confirmadas"], ["cancelled", "Canceladas"]]}
          />
          <FilterSelect
            label="Pagamento"
            value={q.filters.paid}
            onChange={(v) => q.setFilter("paid", v)}
            options={[["true", "Pagas"], ["false", "A pagar"]]}
          />
          <DateRange
            from={q.filters.date_from}
            to={q.filters.date_to}
            onFrom={(v) => q.setFilter("date_from", v)}
            onTo={(v) => q.setFilter("date_to", v)}
          />
          <SortSelect columns={receiptColumns} sort={q.sort} onChange={q.setSort} />
          <ClearFilters visible={q.hasActiveFilters} onClick={q.clear} />
        </ListToolbar>
        <PaySelectionBar
          count={sel.selected.length}
          total={sel.selected.reduce((acc, r) => acc + Number(r.total), 0)}
          busy={busy}
          onPay={() => { setPayError(""); setPaying(sel.selected); }}
          onClear={sel.clear}
        />
        {!rows ? (
          <ListSkeleton label="Carregando entradas…" />
        ) : !rows.results.length ? (
          q.hasActiveFilters ? <Empty onClear={q.clear} /> : (
            <Empty action={<Button size="sm" onClick={() => setOpen(true)}>Registrar entrada</Button>}>
              Nenhuma compra ou produção ainda.
            </Empty>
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
                  <SortableTh label="Data / origem" sortKey="occurred_on" sort={q.sort} onSort={q.toggleSort} />
                  <SortableTh label="Produto / referência" sortKey="product_name" sort={q.sort} onSort={q.toggleSort} />
                  <SortableTh label="Quantidade" sortKey="quantity" sort={q.sort} onSort={q.toggleSort} />
                  <SortableTh label="Custo unitário" sortKey="unit_cost" sort={q.sort} onSort={q.toggleSort} className="col-secondary" />
                  <SortableTh label="Total" sortKey="total" sort={q.sort} onSort={q.toggleSort} />
                  <SortableTh label="Pagamento" sortKey="paid_at" sort={q.sort} onSort={q.toggleSort} />
                  <th>
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.results.map((r) => (
                  <tr key={r.id} {...rowOpen(() => setViewing(r), r.status === "cancelled" ? "opacity-60" : "")}>
                    <td data-label="Selecionar">
                      {isPayable(r) && (
                        <SelectBox
                          checked={sel.has(r.id)}
                          onChange={() => sel.toggle(r.id)}
                          label={`Selecionar ${r.product_name} para pagar`}
                        />
                      )}
                    </td>
                    <td data-label="Data / origem">
                      <span>
                        {r.occurred_on.split("-").reverse().join("/")}
                        <br />
                        {r.kind === "purchase" ? "Compra" : "Produção"}
                      </span>
                    </td>
                    <td data-role="title">
                      <RowTitle onOpen={() => setViewing(r)}>{r.product_name}</RowTitle>
                      <div className="text-xs text-muted-foreground">
                        {[r.supplier, r.reference, r.notes]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    </td>
                    <td data-label="Quantidade">{r.quantity}</td>
                    <td data-label="Custo unitário" className="money col-secondary">{brl(r.unit_cost)}</td>
                    <td data-label="Total" className="money">{brl(r.total)}</td>
                    <td data-label="Pagamento">
                      {r.status === "cancelled" ? (
                        <StatusBadge status="cancelled" />
                      ) : r.kind === "production" ? (
                        "Sem saída automática"
                      ) : r.paid_at ? (
                        <StatusBadge status="paid" />
                      ) : (
                        <span className="inline-flex flex-wrap items-center gap-2">
                        <StatusBadge status="payable" />
                        <ListAction
                          kind="pay"
                          label={`Pagar ${brl(r.total)}`}
                          disabled={busy}
                          onClick={() => { setPayError(""); setPaying([r]); }}
                        />
                        </span>
                      )}
                    </td>
                    <td data-role="actions">
                      {r.status !== "cancelled" && (
                        <ListAction
                          kind="cancel"
                          label="Cancelar entrada"
                          disabled={busy}
                          onClick={() => cancel(r)}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination
          count={rows?.count || 0}
          noun={["entrada", "entradas"]}
          page={q.page}
          hasNext={!!rows?.next}
          onPage={q.setPage}
        />
      </Card>
    </>
  );
}
