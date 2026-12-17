"use client";
import { MAX_AMOUNT } from "@/shared/lib/money";
import { useCallback, useState } from "react";
import { useApi, useLoad } from "@/shared/hooks/use-api";
import { api } from "@/shared/api/client";
import { brl } from "@/shared/lib/format";
import { type Product } from "@/features/catalog/types";
import { type Page } from "@/shared/api/types";
import { allProducts } from "@/features/catalog/api";
import { Button, buttonVariants } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { Field } from "@/shared/components/fields";
import { Input } from "@/shared/ui/input";
import { ErrorMessage, Empty, ListSkeleton } from "@/shared/components/feedback";
import { FormActions } from "@/shared/components/form-actions";
import { PageHeader } from "@/shared/components/page-header";
import { Pagination } from "@/shared/components/pagination";
import { ProductPicker } from "@/features/catalog/components/product-picker";
import { StockQuantity, linhaDeEstoque } from "@/shared/components/stock-quantity";
import Link from "next/link";
import { useClientList, useListQuery } from "@/shared/hooks/use-list-query";
import {
  ClearFilters, DateRange, FilterSelect, ListToolbar, SearchBox, SortSelect,
} from "@/shared/components/list-toolbar";
import { SortableTh } from "@/shared/components/sortable-th";
import { type SortColumn } from "@/shared/lib/list";
import { FormErrorsProvider, useFormErrors } from "@/shared/components/form-errors";
import { coverageCell, coverageStatus, coverageText } from "@/features/inventory/coverage";
import { StatusBadge } from "@/shared/lib/status";
import { linhaInsumo, productionHint, productionLink } from "@/features/inventory/production";
import { TriangleAlert } from "lucide-react";
import { cn } from "@/shared/lib/utils";
type Movement = {
  id: string;
  product_name: string;
  delta: number;
  balance_after: number;
  reason: string;
  created_at: string;
  value_delta: string | null;
};
// Motivos mais comuns de ajuste manual; o campo continua aceitando texto livre. Compra e produção não são ajuste
// (spec 051): passam por Compras e produção, onde a compra vai ao Caixa e a produção baixa os insumos.
const MOTIVOS = [
  "Contagem de inventário",
  "Perda / defeito",
  "Uso pessoal",
  "Devolução",
];

const positionColumns: SortColumn[] = [
  { key: "name", label: "Produto", kind: "text" },
  { key: "quantity", label: "Unidades", kind: "number" },
  { key: "stock_value", label: "Valor a custo", kind: "number" },
  { key: "average_cost", label: "Custo médio / un.", kind: "number" },
  { key: "days_left", label: "Dura", kind: "number" },
];
const movementColumns: SortColumn[] = [
  { key: "created_at", label: "Data", kind: "date" },
  { key: "product__name", label: "Produto", kind: "text" },
  { key: "delta", label: "Variação", kind: "number" },
  { key: "balance_after", label: "Saldo após", kind: "number" },
  { key: "value_delta", label: "Variação em R$", kind: "number" },
];

const NO_PRODUCTS: Product[] = [];

/* Por quanto tempo o estoque dura no ritmo dos últimos 60 dias (spec 054), com o selo "Repor" ou "Parado". */
function Coverage({ p }: { p: Product }) {
  const c = { quantity: p.quantity, sold_60d: p.sold_60d ?? 0, days_left: p.days_left ?? null };
  const status = coverageStatus(c);
  return (
    <span className="inline-flex flex-wrap items-center justify-end gap-2" title={coverageText(c)}>
      {coverageCell(c) !== "—" && <span>{coverageCell(c)}</span>}
      {status ? <StatusBadge status={status} /> : coverageCell(c) === "—" ? <span className="text-muted-foreground">—</span> : null}
    </span>
  );
}

/* Entrada de peça 3D pelo ajuste não baixa insumos (spec 055): avisa, diz o que a produção baixaria e leva para
   Compras e produção já preenchida. Não bloqueia: contagem que achou peça a mais continua sendo ajuste. */
function ProductionHint({ product, delta }: { product: Product | null; delta: number }) {
  const hint = productionHint(product, delta);
  if (!product || !hint) return null;
  return (
    <div
      role="status"
      className="rounded-lg border border-[color-mix(in_srgb,var(--badge-warning)_35%,transparent)] bg-[var(--badge-warning-bg)] p-4 text-sm"
    >
      <p className="flex items-start gap-2 font-semibold text-[var(--badge-warning)]">
        <TriangleAlert aria-hidden className="size-4 mt-0.5 shrink-0" />
        Peça 3D: este ajuste não baixa os insumos.
      </p>
      <p className="mt-2">
        {hint.uses.length
          ? `Se é produção, registre como produção para sair ${hint.uses.map(linhaInsumo).join(", ")}.`
          : "Se é produção, registre como produção. Esta peça ainda não tem filamento nem componente cadastrado nos parâmetros 3D."}
      </p>
      <Link href={productionLink(product.id, delta)} className={cn(buttonVariants({ variant: "outline" }), "mt-3 [font-family:var(--font-display)]")}>
        Registrar como produção
      </Link>
    </div>
  );
}

export default function Inventory() {
  const form = useFormErrors();
  // histórico: paginado, então busca, filtros e ordem vão ao servidor (spec 027); só a última resposta entra
  // (spec 049)
  // 20 por página: com o histórico inteiro a tela passava de 7.000 px no celular (spec 047)
  const q = useListQuery({ direction: "", date_from: "", date_to: "" }, { pageSize: 20 });
  const productsQuery = useLoad<Product[]>("products:all", (signal) => allProducts(signal));
  const rowsQuery = useApi<Page<Movement>>(`movements?${q.queryString}`);
  const products = productsQuery.data ?? NO_PRODUCTS;
  const rows = rowsQuery.data;
  // posição atual: todos os produtos já estão carregados, então busca e ordem acontecem na tela
  const position = useClientList(products, {
    texts: (p) => [p.name, p.sku, p.category_name, p.brand, p.model],
    filters: {
      category: (p, v) => p.category === v,
      balance: (p, v) => (v === "with" ? p.quantity > 0 : p.quantity === 0),
    },
    getters: {
      name: (p) => p.name,
      quantity: (p) => p.quantity,
      stock_value: (p) => p.stock_value,
      average_cost: (p) => (p.quantity ? p.average_cost : null),
      // sem conta (parado ou sem estoque) vai para o fim, como valor vazio
      days_left: (p) => p.days_left ?? null,
    },
  });
  const categoryOptions = Array.from(new Map(products.map((p) => [p.category, p.category_name])).entries());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  // formulário por botão, como em Vendas (spec 047): a tela abre pela posição e pelo histórico
  const [open, setOpen] = useState(false);
  const [delta, setDelta] = useState(0);
  // o produto é estado, e não campo do formulário: form.reset() não limparia
  // o input oculto do seletor de busca
  const [produtoId, setProdutoId] = useState("");
  const [produto, setProduto] = useState<Product | null>(null);
  // custo da entrada já vem do cadastro (peça 3D: o custo de produção calculado); dá para trocar
  const [custo, setCusto] = useState("");
  const [motivo, setMotivo] = useState("");
  const { reload: loadProducts } = productsQuery;
  const { reload: loadMovements } = rowsQuery;
  const load = useCallback(() => {
    loadProducts();
    loadMovements();
  }, [loadProducts, loadMovements]);
  return (
    <>
      <PageHeader
        title="Estoque"
        description="Saldo de cada produto e ajustes de inventário."
        howItWorks={<p>
          Para reposição, use{" "}
          <Link href="/entradas" className="underline">Compras / produção</Link>. Aqui ficam os
          ajustes de inventário (contagem, perda, uso pessoal, devolução). Pedidos baixam o estoque automaticamente.
        </p>}
        actions={
          <Button aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? "Fechar formulário" : "Ajustar inventário"}
          </Button>
        }
      />
      <ErrorMessage message={error || productsQuery.error || rowsQuery.error} />
      {notice && (
        <p role="status" className="text-success mb-4">
          {notice}
        </p>
      )}
      <div className={`grid gap-5 ${open ? "xl:grid-cols-[1fr_2fr]" : ""}`}>
        {open && <Card>
          <h2>Ajustar inventário</h2>
          <FormErrorsProvider errors={form.errors}>
<form {...form.formProps}
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              setNotice("");
              const formEl = e.currentTarget;
              const f = new FormData(formEl);
              try {
                await api("movements", {
                  method: "POST",
                  body: JSON.stringify({
                    product: produtoId,
                    delta: Number(f.get("delta")),
                    reason: f.get("reason"),
                    ...(delta > 0 ? { unit_cost: f.get("unit_cost") } : {}),
                  }),
                });
                setNotice("Movimentação registrada.");
                formEl.reset();
                setDelta(0);
                setMotivo("");
                setProdutoId("");
                setProduto(null);
                setCusto("");
                load();
              } catch (err) {
                setError(form.report(err));
              } finally {
                setBusy(false);
              }
            }}
          >
            <div>
              <label htmlFor="product">Produto</label>
              <ProductPicker
                id="product"
                required
                products={products.filter((p) => !p.is_kit)}
                value={produtoId}
                onChange={(id, p) => {
                  setProdutoId(id);
                  setProduto(p);
                  setCusto(p?.cost_price || "");
                }}
                somenteAtivos={false}
              />
            </div>
            <Field
              name="delta"
              label="Quantidade (+ entrada / − saída)"
              type="number"
              step="1"
              required
              onChange={(e) => setDelta(Number(e.target.value))}
            />
            <ProductionHint product={produto} delta={delta} />
            {delta > 0 && (
              <div>
                <label htmlFor="unit_cost">Custo unitário da entrada (R$)</label>
                <Input
                  id="unit_cost"
                  name="unit_cost"
                  type="number"
                  min="0"
                  step="0.01"
                  max={MAX_AMOUNT}
                  required
                  value={custo}
                  onChange={(e) => setCusto(e.target.value)}
                />
                {produto && Number(produto.cost_price) > 0 && (
                  <p className="text-sm text-muted-foreground mt-1">
                    {produto.printing ? "Custo de produção 3D do cadastro" : "Custo do cadastro"}:{" "}
                    {brl(produto.cost_price)}. Troque se este lote custou diferente.
                  </p>
                )}
              </div>
            )}
            <p className="text-sm text-muted-foreground">
              Ajustes não movimentam caixa. Saídas usam o custo médio; entradas
              exigem o custo conhecido.
            </p>
            <div>
              <label htmlFor="reason">Motivo</label>
              <div className="flex flex-wrap gap-2 mb-2">
                {MOTIVOS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={motivo === m}
                    className={`rounded-full border px-4 min-h-10 sm:min-h-8 text-sm cursor-pointer hover:bg-muted ${
                      motivo === m ? "border-primary bg-muted" : ""
                    }`}
                    onClick={() => setMotivo(m)}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <p className="text-sm text-muted-foreground mb-2">
                Comprou ou produziu? Registre em{" "}
                <Link href="/entradas" className="underline font-semibold">Compras e produção</Link>, para a compra
                ir ao Caixa e a produção baixar os insumos.
              </p>
              {motivo === "Uso pessoal" && (
                <p className="text-sm text-muted-foreground mb-2">
                  {delta > 0
                    ? "Uso pessoal é uma retirada: informe a quantidade com sinal de menos (−)."
                    : "Retirada para uso próprio: sai do estoque ao custo médio, sem venda, sem entrada no Caixa e sem contar como perda ou defeito."}
                </p>
              )}
              <Input
                id="reason"
                name="reason"
                required
                maxLength={240}
                placeholder="Escolha acima ou escreva"
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
              />
            </div>
            <FormActions>
              <Button disabled={busy || !products.length}>
                {busy ? "Registrando…" : "Registrar movimento"}
              </Button>
            </FormActions>
          </form>
</FormErrorsProvider>
        </Card>}
        <Card>
          <h2>Posição atual</h2>
          <ListToolbar activeCount={position.activeFilterCount}>
            <SearchBox
              value={position.search}
              onChange={position.setSearch}
              placeholder="Nome, código, marca ou categoria…"
            />
            <FilterSelect
              label="Categoria"
              value={position.filters.category ?? ""}
              onChange={(v) => position.setFilter("category", v)}
              options={categoryOptions}
              allLabel="Todas"
            />
            <FilterSelect
              label="Saldo"
              value={position.filters.balance ?? ""}
              onChange={(v) => position.setFilter("balance", v)}
              options={[["with", "Com saldo"], ["without", "Sem saldo"]]}
            />
            <SortSelect columns={positionColumns} sort={position.sort} onChange={position.setSort} />
            <ClearFilters visible={position.hasActiveFilters} onClick={position.clear} />
          </ListToolbar>
          <div className="overflow-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <SortableTh label="Produto" sortKey="name" sort={position.sort} onSort={position.toggle} />
                  <SortableTh label="Unidades" sortKey="quantity" sort={position.sort} onSort={position.toggle} />
                  <SortableTh label="Valor a custo" sortKey="stock_value" sort={position.sort} onSort={position.toggle} />
                  <SortableTh label="Custo médio / un." sortKey="average_cost" sort={position.sort} onSort={position.toggle} />
                  <SortableTh label="Dura" sortKey="days_left" sort={position.sort} onSort={position.toggle} />
                </tr>
              </thead>
              <tbody>
                {(position.visible ?? []).map((p) => (
                  <tr key={p.id} className={linhaDeEstoque(p.quantity)}>
                    <td data-role="title">
                      {/* a conta por extenso fica na janela do produto (spec 054) */}
                      <Link href={`/produtos?ver=${p.id}`} className="underline-offset-2 hover:underline">{p.name}</Link>
                    </td>
                    <td data-label="Unidades"><StockQuantity quantity={p.quantity} /></td>
                    <td data-label="Valor a custo" className="money">{brl(p.stock_value)}</td>
                    <td data-label="Custo médio / un." className="money">
                      {p.quantity ? brl(p.average_cost) : "—"}
                    </td>
                    <td data-label="Dura"><Coverage p={p} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!products.length && <Empty action={<Link href="/produtos" className="text-primary font-semibold py-2">Cadastrar produto →</Link>}>Nenhum produto ainda.</Empty>}
            {products.length > 0 && !position.visible?.length && (
              <Empty onClear={position.clear} />
            )}
          </div>
        </Card>
      </div>
      <Card className="mt-5">
        <h2>Histórico de movimentações</h2>
        <ListToolbar activeCount={q.activeFilterCount}>
          <SearchBox value={q.search} onChange={q.setSearch} placeholder="Produto, código ou motivo…" />
          <FilterSelect
            label="Tipo"
            value={q.filters.direction}
            onChange={(v) => q.setFilter("direction", v)}
            options={[["in", "Entradas"], ["out", "Saídas"]]}
          />
          <DateRange
            from={q.filters.date_from}
            to={q.filters.date_to}
            onFrom={(v) => q.setFilter("date_from", v)}
            onTo={(v) => q.setFilter("date_to", v)}
          />
          <SortSelect columns={movementColumns} sort={q.sort} onChange={q.setSort} />
          <ClearFilters visible={q.hasActiveFilters} onClick={q.clear} />
        </ListToolbar>
        {!rows ? (
          <ListSkeleton label="Carregando movimentações…" />
        ) : !rows.results.length ? (
          q.hasActiveFilters ? <Empty onClear={q.clear} /> : (
            <Empty action={<Link href="/entradas?nova=1" className="text-primary font-semibold py-2">Registrar compra ou produção →</Link>}>
              Nenhuma movimentação ainda.
            </Empty>
          )
        ) : (
          <div className="overflow-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <SortableTh label="Data" sortKey="created_at" sort={q.sort} onSort={q.toggleSort} />
                  <SortableTh label="Produto" sortKey="product__name" sort={q.sort} onSort={q.toggleSort} />
                  <SortableTh label="Variação" sortKey="delta" sort={q.sort} onSort={q.toggleSort} />
                  <SortableTh label="Saldo após" sortKey="balance_after" sort={q.sort} onSort={q.toggleSort} />
                  <th>Motivo</th>
                  <SortableTh label="Variação em R$" sortKey="value_delta" sort={q.sort} onSort={q.toggleSort} />
                </tr>
              </thead>
              <tbody>
                {rows.results.map((m) => (
                  <tr key={m.id}>
                    <td data-label="Data">{new Date(m.created_at).toLocaleString("pt-BR")}</td>
                    <td data-role="title">{m.product_name}</td>
                    <td data-label="Variação">
                      {m.delta > 0 ? "+" : ""}
                      {m.delta}
                    </td>
                    <td data-label="Saldo após">{m.balance_after}</td>
                    <td data-label="Motivo">{m.reason}</td>
                    <td data-label="Variação em R$" className="money">
                      {m.value_delta === null
                        ? "Anterior ao controle de custos"
                        : brl(m.value_delta)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination
          count={rows?.count || 0}
          noun={["movimentação", "movimentações"]}
          page={q.page}
          hasNext={!!rows?.next}
          onPage={q.setPage}
        />
      </Card>
    </>
  );
}
