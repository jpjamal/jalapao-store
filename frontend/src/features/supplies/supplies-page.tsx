"use client";
import { MAX_AMOUNT } from "@/shared/lib/money";
import { useEffect, useState } from "react";
import { useApi } from "@/shared/hooks/use-api";
import { api } from "@/shared/api/client";
import { brl } from "@/shared/lib/format";
import { brlGrama } from "@/features/supplies/api";
import { duracaoTexto, rolosTexto, saldoTexto } from "@/features/supplies/format";
import { type Supply, type SupplyCategory } from "@/features/supplies/types";
import { SupplyCategoriesPanel } from "@/features/supplies/components/supply-categories-panel";
import { SupplyActionForm, type SupplyAction } from "@/features/supplies/components/supply-action-form";
import { FinishSupplyDialog } from "@/features/supplies/components/finish-supply-dialog";
import { SupplyHistory } from "@/features/supplies/components/supply-history";
import { type Page } from "@/shared/api/types";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { Input } from "@/shared/ui/input";
import { FormActions } from "@/shared/components/form-actions";
import { PageHeader } from "@/shared/components/page-header";
import { Pagination } from "@/shared/components/pagination";
import { ErrorMessage, Empty, ListSkeleton } from "@/shared/components/feedback";
import { Field } from "@/shared/components/fields";
import { useListQuery } from "@/shared/hooks/use-list-query";
import {
  ClearFilters, FilterSelect, ListToolbar, SearchBox, SortSelect,
} from "@/shared/components/list-toolbar";
import { SortableTh } from "@/shared/components/sortable-th";
import { type SortColumn } from "@/shared/lib/list";
import { ListAction } from "@/shared/components/list-action";
import { DetailDialog, DetailList, RowTitle, rowOpen } from "@/shared/components/detail-dialog";
import { StatusBadge } from "@/shared/lib/status";
import { FormErrorsProvider, useFormErrors } from "@/shared/components/form-errors";
import { Select } from "@/shared/ui/select";

function SupplyForm({
  supply,
  categories,
  materials,
  done,
  cancel,
}: {
  supply: Supply | null;
  categories: SupplyCategory[];
  materials: string[];
  done: () => void;
  cancel: () => void;
}) {
  const form = useFormErrors();
  // o formulário abre no topo da página: com a lista longa, leva a tela até ele
  useEffect(() => {
    document.getElementById("form-insumo")?.scrollIntoView({ block: "start" });
  }, []);
  // ativas para escolher; a categoria atual continua aparecendo mesmo se foi desativada
  const options = categories.filter((c) => c.active || c.id === supply?.category);
  const [categoryId, setCategoryId] = useState(supply?.category || options[0]?.id || "");
  const isFilament = !!categories.find((c) => c.id === categoryId)?.is_filament;
  const [rollWeight, setRollWeight] = useState(supply?.roll_weight_g ?? "");
  const [rollPrice, setRollPrice] = useState(supply?.roll_price ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const perGram = Number(rollWeight) > 0 && rollPrice !== "" ? Number(rollPrice) / Number(rollWeight) : null;
  return (
    <Card id="form-insumo" className="mb-6">
      <h2>{supply ? "Editar insumo" : "Novo insumo"}</h2>
      <ErrorMessage message={error} />
      <FormErrorsProvider errors={form.errors}>
<form {...form.formProps}
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          const f = new FormData(e.currentTarget);
          const payload: Record<string, unknown> = {
            category: categoryId,
            name: f.get("name"),
            unit: f.get("unit"),
            notes: f.get("notes"),
            active: f.get("active") === "on",
          };
          if (isFilament) {
            payload.material = f.get("material");
            payload.color = f.get("color");
            payload.roll_weight_g = rollWeight;
            payload.roll_price = rollPrice;
          }
          try {
            await api(`supplies${supply ? `/${supply.id}` : ""}`, {
              method: supply ? "PATCH" : "POST",
              body: JSON.stringify(payload),
            });
            done();
          } catch (err) {
            setError(form.report(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="grid md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="category">Categoria</label>
            <Select
              id="category"
              data-field="category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              required
            >
              {options.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.active ? "" : " (inativa)"}
                </option>
              ))}
            </Select>
          </div>
          <Field name="name" label="Nome do insumo" value={supply?.name} required maxLength={120} />
          {isFilament ? (
            // filamento é contado em gramas (spec 041); a compra continua em rolos
            <div>
              <label>Unidade</label>
              <input type="hidden" name="unit" value="g" />
              <p className="mt-2 text-sm text-muted-foreground">
                Gramas. A compra é em rolos e entra no saldo como rolos × peso do rolo.
              </p>
            </div>
          ) : (
            <Field
              name="unit"
              label="Unidade (como você conta: unidade, metro, folha…)"
              value={supply?.unit ?? "unidade"}
              required
              maxLength={30}
              key="unit"
            />
          )}
        </div>
        {isFilament && (
          <>
            <div className="grid md:grid-cols-4 gap-4 mt-4">
              <div>
                <label htmlFor="material">Material</label>
                <Input
                  id="material"
                  name="material"
                  list="materiais"
                  defaultValue={supply?.material}
                  required
                  maxLength={40}
                  placeholder="PLA, PETG…"
                />
                <datalist id="materiais">
                  {materials.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </div>
              <Field name="color" label="Cor" value={supply?.color} required maxLength={40} />
              <div>
                <label htmlFor="roll_weight_g">Peso do rolo (g)</label>
                <Input
                  id="roll_weight_g"
                  type="number"
                  min="0.001"
                  step="0.001"
                  value={rollWeight}
                  onChange={(e) => setRollWeight(e.target.value)}
                  required
                />
              </div>
              <div>
                <label htmlFor="roll_price">Preço do rolo (R$)</label>
                <Input
                  id="roll_price"
                  type="number"
                  min="0"
                  step="0.01"
                  max={MAX_AMOUNT}
                  value={rollPrice}
                  onChange={(e) => setRollPrice(e.target.value)}
                  required
                />
              </div>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              {perGram === null
                ? "Informe o peso e o preço do rolo para ver o preço por grama."
                : `Preço por grama: ${brlGrama(perGram)} · por kg: ${brl(perGram * 1000)}`}
            </p>
          </>
        )}
        <div className="mt-4">
          <Field name="notes" label="Observação" value={supply?.notes} maxLength={500} />
        </div>
        <label className="flex items-center gap-2 my-5">
          <input type="checkbox" name="active" defaultChecked={supply?.active ?? true} />
          Insumo ativo
        </label>
        <FormActions>
          <Button disabled={busy}>{busy ? "Salvando…" : "Salvar insumo"}</Button>
          <Button type="button" variant="outline" onClick={cancel} disabled={busy}>
            Cancelar
          </Button>
        </FormActions>
      </form>
</FormErrorsProvider>
    </Card>
  );
}

const supplyColumns: SortColumn[] = [
  { key: "name", label: "Insumo", kind: "text" },
  { key: "category__name", label: "Categoria", kind: "text" },
  { key: "stock__quantity", label: "Saldo", kind: "number" },
  { key: "unit_cost", label: "Custo unitário", kind: "number" },
  { key: "active", label: "Status", kind: "text" },
];

const NO_MATERIALS: string[] = [];

export default function Supplies() {
  // busca, filtros, ordem e página, no servidor (spec 027); só a resposta da última busca entra (spec 049)
  const q = useListQuery({ category: "", active: "", in_stock: "" });
  const query = useApi<Page<Supply>>(`supplies?${q.queryString}`);
  const categoriesQuery = useApi<Page<SupplyCategory>>("supply-categories");
  const materialsQuery = useApi<{ results: string[] }>("supplies/materials");
  const data = query.data;
  const categories = categoriesQuery.data?.results ?? null;
  // sem a lista de materiais o campo continua aceitando texto livre: o erro dela não aparece
  const materials = materialsQuery.data?.results ?? NO_MATERIALS;
  const error = query.error || categoriesQuery.error;
  const [editing, setEditing] = useState<Supply | null | undefined>(undefined);
  const [viewing, setViewing] = useState<Supply | null>(null);
  const [showCategories, setShowCategories] = useState(false);
  // duas abas (spec 024): o cadastro com o saldo, e as compras e movimentos
  const [tab, setTab] = useState<"cadastro" | "historico">("cadastro");
  const [action, setAction] = useState<{ kind: SupplyAction; supply: Supply } | undefined>(undefined);
  const [finishing, setFinishing] = useState<Supply | null>(null);
  const [notice, setNotice] = useState("");
  const [historyKey, setHistoryKey] = useState(0);
  const loadCategories = categoriesQuery.reload;
  const load = query.reload;
  function supplyActions(s: Supply, text: boolean) {
    return (
      <>
        {s.active && (
          <ListAction showText={text} kind="buy" label="Registrar compra" variant="default"
            onClick={() => { setNotice(""); setAction({ kind: "buy", supply: s }); }} />
        )}
        {s.used_until_empty ? (
          <ListAction showText={text} kind="finish" label="Acabou" disabled={s.quantity === 0}
            onClick={() => { setNotice(""); setViewing(null); setFinishing(s); }} />
        ) : (
          <ListAction
            showText={text}
            kind="consume"
            label="Dar baixa no estoque"
            disabled={s.quantity === 0}
            onClick={() => { setNotice(""); setAction({ kind: "baixa", supply: s }); }}
          />
        )}
        <ListAction showText={text} kind="adjust" label="Ajustar estoque"
          onClick={() => { setNotice(""); setAction({ kind: "ajuste", supply: s }); }} />
        <ListAction showText={text} kind="edit" label="Editar insumo" onClick={() => setEditing(s)} />
      </>
    );
  }
  return (
    <>
      <PageHeader
        title="Insumos"
        description="O que a loja consome para fabricar, embalar e operar."
        howItWorks={<p>Filamento, embalagens, etiquetas, colas, ferramentas. Insumo não é produto: não se vende nem aparece em vendas e anúncios.</p>}
        actions={
          tab === "cadastro" ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setShowCategories((v) => !v)}>
                {showCategories ? "Fechar categorias" : "Gerenciar categorias"}
              </Button>
              <Button onClick={() => setEditing(null)}>Novo insumo</Button>
            </div>
          ) : undefined
        }
      />
      <div role="tablist" aria-label="Seções de Insumos" className="flex gap-2 mb-5">
        {(
          [
            ["cadastro", "Cadastro e estoque"],
            ["historico", "Compras e movimentos"],
          ] as const
        ).map(([id, label]) => (
          <Button
            key={id}
            role="tab"
            aria-selected={tab === id}
            variant={tab === id ? "default" : "outline"}
            onClick={() => setTab(id)}
          >
            {label}
          </Button>
        ))}
      </div>
      <ErrorMessage message={error} />
      {tab === "historico" && (
        <SupplyHistory
          refreshKey={historyKey}
          onChanged={() => {
            load();
          }}
        />
      )}
      {tab === "cadastro" && notice && (
        <p role="status" className="border border-[var(--success)] text-[var(--success)] rounded-md p-3 mb-4">
          {notice}
        </p>
      )}
      {viewing && (
        <DetailDialog
          title={viewing.name}
          subtitle={viewing.category_name}
          onClose={() => setViewing(null)}
          actions={supplyActions(viewing, true)}
        >
          <DetailList
            items={[
              ["Saldo", saldoTexto(viewing)],
              [
                "Duração média",
                viewing.used_until_empty
                  ? duracaoTexto(viewing.average_duration_days) || "Aparece depois do primeiro \u201cAcabou\u201d"
                  : "",
              ],
              [
                "Custo unitário nas vendas",
                viewing.category_is_filament
                  ? "Filamento não sai na venda: sai em gramas na produção, e o custo está na peça"
                  : viewing.unit_cost != null
                    ? brl(viewing.unit_cost)
                    : "Ainda sem custo: registre uma compra ou um ajuste de entrada com custo",
              ],
              [
                "Sem custo nas vendas",
                viewing.uncosted
                  ? `${viewing.uncosted} ${viewing.unit} (já contados como despesa ou sem custo informado; saem primeiro)`
                  : "",
              ],
              ["Material", viewing.material],
              ["Cor", viewing.color],
              ["Peso do rolo", viewing.roll_weight_g ? `${Number(viewing.roll_weight_g)} g` : ""],
              ["Preço do rolo", viewing.roll_price != null ? brl(viewing.roll_price) : ""],
              [
                "Por grama / por kg",
                viewing.price_per_gram != null
                  ? `${brlGrama(viewing.price_per_gram)} / ${brl(viewing.price_per_kg ?? 0)}`
                  : "",
              ],
              ["Situação", viewing.active ? "Ativo" : "Inativo"],
            ]}
          />
          {viewing.notes && <p className="text-sm whitespace-pre-line">{viewing.notes}</p>}
        </DetailDialog>
      )}
      {finishing && (
        <FinishSupplyDialog
          key={finishing.id}
          supply={finishing}
          done={(message) => {
            setFinishing(null);
            setNotice(message);
            setHistoryKey((k) => k + 1);
            load();
          }}
          cancel={() => {
            // o saldo pode ter mudado em outra tela: volta com a lista em dia
            setFinishing(null);
            load();
          }}
        />
      )}
      {tab === "cadastro" && action && (
        <SupplyActionForm
          key={`${action.kind}-${action.supply.id}`}
          supply={action.supply}
          action={action.kind}
          done={(message) => {
            setAction(undefined);
            setNotice(message);
            setHistoryKey((k) => k + 1);
            load();
          }}
          cancel={() => setAction(undefined)}
        />
      )}
      {tab === "cadastro" && showCategories && <SupplyCategoriesPanel onChanged={loadCategories} />}
      {tab === "cadastro" && editing !== undefined && categories && (
        <SupplyForm
          key={editing?.id || "new"}
          supply={editing}
          categories={categories}
          materials={materials}
          done={() => {
            setEditing(undefined);
            load();
            loadCategories();
          }}
          cancel={() => setEditing(undefined)}
        />
      )}
      {tab === "cadastro" && (
      <Card>
        <ListToolbar activeCount={q.activeFilterCount}>
          <SearchBox value={q.search} onChange={q.setSearch} placeholder="Nome, cor, material ou categoria…" />
          <FilterSelect
            label="Categoria"
            value={q.filters.category}
            onChange={(v) => q.setFilter("category", v)}
            options={(categories || []).map((c) => [c.id, c.name])}
            allLabel="Todas"
          />
          <FilterSelect
            label="Situação"
            value={q.filters.active}
            onChange={(v) => q.setFilter("active", v)}
            options={[["true", "Ativos"], ["false", "Inativos"]]}
          />
          <FilterSelect
            label="Saldo"
            value={q.filters.in_stock}
            onChange={(v) => q.setFilter("in_stock", v)}
            options={[["true", "Com saldo"], ["false", "Sem saldo"]]}
          />
          <SortSelect columns={supplyColumns} sort={q.sort} onChange={q.setSort} />
          <ClearFilters visible={q.hasActiveFilters} onClick={q.clear} />
        </ListToolbar>
        {!data ? (
          <ListSkeleton label="Carregando insumos…" />
        ) : !data.results.length ? (
          q.hasActiveFilters ? <Empty onClear={q.clear} /> : (
            <Empty action={<Button size="sm" onClick={() => setEditing(null)}>Cadastrar insumo</Button>}>Nenhum insumo ainda.</Empty>
          )
        ) : (
          <div className="overflow-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <SortableTh label="Insumo" sortKey="name" sort={q.sort} onSort={q.toggleSort} />
                  <SortableTh label="Categoria" sortKey="category__name" sort={q.sort} onSort={q.toggleSort} className="col-secondary" />
                  <SortableTh label="Saldo" sortKey="stock__quantity" sort={q.sort} onSort={q.toggleSort} />
                  <SortableTh label="Custo unitário" sortKey="unit_cost" sort={q.sort} onSort={q.toggleSort} />
                  <th className="col-secondary">Por grama / por kg</th>
                  <SortableTh label="Status" sortKey="active" sort={q.sort} onSort={q.toggleSort} />
                  <th>
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.results.map((s) => (
                  <tr key={s.id} {...rowOpen(() => setViewing(s))}>
                    <td data-role="title">
                      <RowTitle onOpen={() => setViewing(s)}><strong>{s.name}</strong></RowTitle>
                      {s.category_is_filament && (
                        <p className="text-xs text-muted-foreground font-normal">
                          {[s.material, s.color].filter(Boolean).join(" · ")}
                          {s.roll_weight_g ? ` · rolo de ${Number(s.roll_weight_g)} g` : ""}
                        </p>
                      )}
                    </td>
                    <td data-label="Categoria" className="col-secondary">{s.category_name}</td>
                    <td data-label="Saldo">
                      <strong>{s.quantity.toLocaleString("pt-BR")}</strong> {s.unit}
                      {s.needs_purchase && <StatusBadge status="buy" className="ml-2" />}
                      {s.average_duration_days != null && (
                        <p className="text-xs text-muted-foreground font-normal">
                          {duracaoTexto(s.average_duration_days)}
                        </p>
                      )}
                      {s.category_is_filament && (
                        <p className="text-xs text-muted-foreground font-normal">
                          {rolosTexto(s.quantity, s.roll_weight_g).trim()}
                        </p>
                      )}
                      {!s.category_is_filament && s.uncosted > 0 && (
                        <p className="text-xs text-muted-foreground font-normal">{s.uncosted} sem custo</p>
                      )}
                    </td>
                    <td data-label="Custo unitário" className="money">
                      {s.category_is_filament
                        ? s.roll_price != null ? `${brl(s.roll_price)} o rolo` : "—"
                        : s.unit_cost != null ? brl(s.unit_cost) : "—"}
                    </td>
                    <td data-label="Por grama / por kg" className="money col-secondary">
                      {s.price_per_gram != null
                        ? `${brlGrama(s.price_per_gram)} / ${brl(s.price_per_kg ?? 0)}`
                        : "—"}
                    </td>
                    <td data-label="Status"><StatusBadge status={s.active ? "active" : "inactive"} /></td>
                    <td data-role="actions">
                      <div className="flex flex-wrap gap-2">
                        {supplyActions(s, false)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination
          count={data?.count || 0}
          noun={["insumo", "insumos"]}
          page={q.page}
          hasNext={!!data?.next}
          onPage={q.setPage}
        />
      </Card>
      )}
    </>
  );
}
