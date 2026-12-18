"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useApi, useLoad } from "@/shared/hooks/use-api";
import { api } from "@/shared/api/client";
import { brl } from "@/shared/lib/format";
import { type Category, type Product, type Printing } from "@/features/catalog/types";
import { FilamentLines, type FilamentLine } from "@/features/catalog/components/filament-lines";
import { DefaultSupplies, type KitLine } from "@/features/catalog/components/default-supplies";
import { KitParts } from "@/features/catalog/components/kit-parts";
import { kitText, type KitPartLine } from "@/features/catalog/kit";
import { allProducts } from "@/features/catalog/api";
import { CategoriesPanel } from "@/features/catalog/components/categories-panel";
import {
  ComponentLines, componentsPayload, type ComponentLine,
} from "@/features/catalog/components/component-lines";
import { allSupplies } from "@/features/supplies/api";
import { type Supply } from "@/features/supplies/types";
import { type Page } from "@/shared/api/types";
import { Button } from "@/shared/ui/button";
import { useListQuery } from "@/shared/hooks/use-list-query";
import { ClearFilters, FilterSelect, ListToolbar, SearchBox, SortSelect } from "@/shared/components/list-toolbar";
import { SortableTh } from "@/shared/components/sortable-th";
import { type SortColumn } from "@/shared/lib/list";
import { FormActions } from "@/shared/components/form-actions";
import { PageHeader } from "@/shared/components/page-header";
import { Pagination } from "@/shared/components/pagination";
import { Card } from "@/shared/ui/card";
import { ErrorMessage, Empty, ListSkeleton } from "@/shared/components/feedback";
import { Field, MoneyField } from "@/shared/components/fields";
import { StockQuantity, linhaDeEstoque } from "@/shared/components/stock-quantity";
import { ListAction } from "@/shared/components/list-action";
import { DetailDialog, DetailList, RowTitle, rowOpen } from "@/shared/components/detail-dialog";
import { StatusBadge } from "@/shared/lib/status";
import { ProductThumb } from "@/features/catalog/components/product-thumb";
import { FormErrorsProvider, useFormErrors } from "@/shared/components/form-errors";
import { Select } from "@/shared/ui/select";
import { ProductSalesChart } from "@/features/catalog/components/product-sales-chart";
import { coverageText } from "@/features/inventory/coverage";

const NO_SUPPLIES: Supply[] = [];

const defaults: Printing = {
  filament_price_kg: "115",
  weight_g: "45",
  power_w: "200",
  hours: 0,
  minutes: 0,
  energy_price_kwh: "1.56",
  labor_cost: "0",
  fixed_cost: "0",
  markup_percent: "100",
};
const NO_PRODUCTS: Product[] = [];

function ProductForm({
  product,
  source,
  initialGtin,
  categories,
  done,
  cancel,
}: {
  product: Product | null;
  /* produto novo vindo da tela Escanear (spec 074): o código lido já preenchido */
  initialGtin?: string;
  /* copiar produto (spec 070): o formulário de produto novo abre com os dados deste */
  source?: Product | null;
  categories: Category[];
  done: (saved: Product) => void;
  cancel: () => void;
}) {
  const form = useFormErrors();
  const base = product ?? source ?? null;
  const [isKit, setIsKit] = useState(!!base?.is_kit);
  // ativas para escolher; a categoria atual do produto continua aparecendo mesmo se foi desativada. Kit não usa 3D.
  const options = categories
    .filter((c) => c.active || c.id === base?.category)
    .filter((c) => !isKit || !c.uses_printing_profile);
  // produto novo começa na categoria comum mais antiga, a mesma que o backend usa sem escolha
  const padrao = options
    .filter((c) => !c.uses_printing_profile)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))[0];
  const [categoryId, setCategoryId] = useState(
    base?.category || padrao?.id || options[0]?.id || "",
  );
  const usesPrinting = !isKit && !!categories.find((c) => c.id === categoryId)?.uses_printing_profile;
  // peças do kit (spec 069)
  const [kitParts, setKitParts] = useState<KitPartLine[]>(() =>
    (base?.kit_parts || []).map((l) => ({ uid: crypto.randomUUID(), part: l.part, quantity: String(l.quantity) })),
  );
  const productsQuery = useLoad<Product[]>(isKit ? "products:all" : null, (signal) => allProducts(signal));
  const [copyImages, setCopyImages] = useState(true);
  // filamentos da peça multicolor (spec 024); sem linhas vale o preço por kg e o peso digitados
  const [lines, setLines] = useState<FilamentLine[]>(() =>
    (base?.printing?.filaments || []).map((l) => ({
      uid: crypto.randomUUID(),
      filament: l.filament,
      grams: String(Number(l.grams)),
      roll_price: l.roll_price,
      roll_weight_g: l.roll_weight_g,
      outdated: l.price_outdated,
      refresh: false,
    })),
  );
  // componentes que vão dentro da peça 3D (spec 041)
  const [parts, setParts] = useState<ComponentLine[]>(() =>
    (base?.printing?.components || []).map((l) => ({
      uid: crypto.randomUUID(),
      supply: l.supply,
      quantity: String(l.quantity),
      unit_cost: l.unit_cost,
      outdated: l.price_outdated,
      refresh: false,
    })),
  );
  // insumos para os componentes e a embalagem padrão; sem eles o formulário continua (lista vazia)
  const suppliesQuery = useLoad<Supply[]>("supplies:all", (signal) => allSupplies(signal));
  const supplies = suppliesQuery.data ?? NO_SUPPLIES;
  // embalagem padrão (spec 040)
  const [kit, setKit] = useState<KitLine[]>(() =>
    (base?.default_supplies || []).map((l) => ({
      uid: crypto.randomUUID(),
      supply: l.supply,
      quantity: String(l.quantity),
    })),
  );
  const withLines = lines.length > 0;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const profile = base?.printing || defaults;
  // o formulário abre no topo da página: com a lista longa, leva a tela até ele. Na cópia de peça 3D, até o filamento,
  // que costuma mudar com a cor (spec 070); o nome continua com o foco para ser trocado
  useEffect(() => {
    const target = source && source.printing?.filaments?.length ? "form-filamentos" : "form-produto";
    document.getElementById(target)?.scrollIntoView({ block: "start" });
    if (source) (document.querySelector("#form-produto input[name=name]") as HTMLInputElement | null)?.select();
  }, [source]);
  return (
    <Card id="form-produto" className="mb-6">
      <h2>{product ? "Editar produto" : source ? `Copiar “${source.name}”` : "Novo produto"}</h2>
      {source && (
        <p className="text-sm text-muted-foreground mb-3 max-w-[65ch]">
          Troque o nome (por exemplo, com a cor) e confira o resto. O produto novo ganha outro código, começa com estoque zero e
          sem código de barras. O original não muda.
        </p>
      )}
      <ErrorMessage message={error} />
      <FormErrorsProvider errors={form.errors}>
<form {...form.formProps}
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          const f = new FormData(e.currentTarget);
          const payload: Record<string, unknown> = {
            name: f.get("name"),
            gtin: f.get("gtin"),
            category: categoryId,
            brand: f.get("brand"),
            model: f.get("model"),
            // nome próprio no formulário: "weight_g" já é o filamento nos parâmetros 3D
            weight_g: f.get("product_weight_g") || null,
            description: f.get("description"),
            active: f.get("active") === "on",
            default_supplies: kit
              .filter((l) => l.supply)
              .map((l) => ({ supply: l.supply, quantity: Number(l.quantity) })),
            is_kit: isKit,
          };
          if (isKit) payload.kit_parts = kitParts.filter((l) => l.part).map((l) => ({ part: l.part, quantity: Number(l.quantity) }));
          if (source) {
            payload.copied_from = source.id;
            payload.copy_images = copyImages;
          }
          if (usesPrinting) {
            // com linhas, o peso e o preço por kg vêm delas e o servidor calcula
            const manual = Object.keys(defaults).filter(
              (k) => !(withLines && ["weight_g", "filament_price_kg"].includes(k)),
            );
            payload.printing = {
              ...Object.fromEntries(manual.map((k) => [k, f.get(k)])),
              filaments: lines.map((l) => ({
                filament: l.filament,
                grams: l.grams,
                refresh_price: l.refresh,
              })),
              components: componentsPayload(parts),
            };
          } else {
            // no kit o custo é a soma das peças, calculado no servidor
            if (!isKit) payload.cost_price = f.get("cost_price");
            payload.sale_price = f.get("sale_price");
          }
          try {
            const saved = await api<Product>(`products${product ? `/${product.id}` : ""}`, {
              method: product ? "PATCH" : "POST",
              body: JSON.stringify(payload),
            });
            done(saved);
          } catch (err) {
            setError(form.report(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="grid md:grid-cols-3 gap-4">
          <Field
            name="name"
            label={source ? "Nome do produto novo" : "Nome do produto"}
            value={base?.name}
            required
            maxLength={200}
          />
          <div>
            <label>Código (SKU)</label>
            <p className="mt-2 text-sm text-muted-foreground">
              {product?.sku || (source ? "Novo, gerado ao salvar" : "Gerado automaticamente ao salvar")}
            </p>
          </div>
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
          <Field
            name="brand"
            label="Marca"
            value={base?.brand}
            maxLength={100}
          />
          <Field
            name="model"
            label="Modelo"
            value={base?.model}
            maxLength={100}
          />
          <Field
            name="product_weight_g"
            label="Peso do produto (g)"
            type="number"
            min="0"
            step="0.001"
            value={base?.weight_g ?? ""}
          />
          <Field
            name="gtin"
            label="Código de barras (GTIN/EAN) — opcional"
            value={product?.gtin ?? initialGtin ?? ""}
            inputMode="numeric"
            maxLength={30}
            placeholder="8, 12, 13 ou 14 dígitos"
          />
          <div className="md:col-span-3">
            <Field
              name="description"
              label="Descrição"
              value={base?.description}
            />
          </div>
        </div>
        {usesPrinting ? (
          <>
            <p className="my-4 text-muted-foreground">
              Custo e preço sugerido são calculados a partir dos parâmetros
              abaixo. Margem é o acréscimo sobre o custo.
            </p>
            <div id="form-filamentos"><FilamentLines lines={lines} onChange={setLines} supplies={supplies} /></div>
            <ComponentLines lines={parts} onChange={setParts} supplies={supplies} />
            <div className="grid md:grid-cols-3 gap-4">
              {withLines ? (
                <p className="md:col-span-3 text-sm text-muted-foreground">
                  Peso e custo do filamento vêm das linhas de filamento acima.
                </p>
              ) : (
                <>
                  <MoneyField
                    name="filament_price_kg"
                    label="Filamento (R$/kg)"
                    value={profile.filament_price_kg}
                  />
                  <Field
                    name="weight_g"
                    label="Peso (g)"
                    value={profile.weight_g}
                    type="number"
                    min="0.001"
                    step="0.001"
                    required
                  />
                </>
              )}
              <MoneyField
                name="power_w"
                label="Potência (W)"
                value={profile.power_w}
              />
              <Field
                name="hours"
                label="Horas"
                type="number"
                min="0"
                step="1"
                value={profile.hours}
                required
              />
              <Field
                name="minutes"
                label="Minutos"
                type="number"
                min="0"
                max="59"
                step="1"
                value={profile.minutes}
                required
              />
              <Field
                name="energy_price_kwh"
                label="Energia (R$/kWh)"
                type="number"
                min="0"
                step="0.0001"
                value={profile.energy_price_kwh}
                required
              />
              <MoneyField
                name="labor_cost"
                label="Mão de obra (R$)"
                value={profile.labor_cost}
              />
              <MoneyField
                name="fixed_cost"
                label="Custo fixo (R$)"
                value={profile.fixed_cost}
              />
              <MoneyField
                name="markup_percent"
                label="Acréscimo sobre custo (%)"
                value={profile.markup_percent}
              />
            </div>
          </>
        ) : (
          <div className="grid md:grid-cols-2 gap-4 mt-4">
            {!isKit && (
              <MoneyField
                name="cost_price"
                label="Custo de referência (R$)"
                value={base?.cost_price}
              />
            )}
            <MoneyField
              name="sale_price"
              label="Preço de venda (R$)"
              value={base?.sale_price}
            />
          </div>
        )}
        <label className="flex items-start gap-2 mt-5">
          <input type="checkbox" checked={isKit} onChange={(e) => setIsKit(e.target.checked)} className="mt-1" />
          <span>
            <strong>É um kit</strong>
            <span className="block text-sm text-muted-foreground">
              Vende várias peças juntas, como carregador com cabo. Não tem estoque próprio: a venda tira as peças.
            </span>
          </span>
        </label>
        {isKit && (
          <KitParts lines={kitParts} onChange={setKitParts} products={productsQuery.data ?? NO_PRODUCTS}
            selfId={product?.id} />
        )}
        <DefaultSupplies lines={kit} onChange={setKit} supplies={supplies} />
        {source && (source.cover_image ? (
          <label className="flex items-center gap-2 mt-5">
            <input type="checkbox" checked={copyImages} onChange={(e) => setCopyImages(e.target.checked)} />
            Copiar as fotos do produto original
          </label>
        ) : null)}
        <label className="flex items-center gap-2 my-5">
          <input
            type="checkbox"
            name="active"
            defaultChecked={base?.active ?? true}
          />
          Produto ativo
        </label>
        <FormActions>
          <Button disabled={busy}>
            {busy ? "Salvando…" : "Salvar produto"}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={cancel}
            disabled={busy}
          >
            Cancelar
          </Button>
        </FormActions>
      </form>
</FormErrorsProvider>
    </Card>
  );
}
const productColumns: SortColumn[] = [
  { key: "name", label: "Produto", kind: "text" },
  { key: "category__name", label: "Categoria", kind: "text" },
  { key: "cost_price", label: "Custo de referência", kind: "number" },
  { key: "margin", label: "Margem", kind: "number" },
  { key: "sale_price", label: "Preço", kind: "number" },
  { key: "stock__quantity", label: "Estoque", kind: "number" },
  { key: "active", label: "Status", kind: "text" },
];

// o endereço não muda enquanto a tela está aberta: nada a assinar
const semAssinatura = () => () => {};

const pctBr = (v: string) => `${Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

/* Margem antes de taxas (spec 054): negativa ganha o selo "Abaixo do custo"; sem preço, "—". */
function Margin({ value }: { value?: string | null }) {
  if (value == null) return <span className="text-muted-foreground">—</span>;
  if (Number(value) < 0)
    return (
      <span className="inline-flex flex-wrap items-center justify-end gap-2">
        <span>{pctBr(value)}</span>
        <StatusBadge status="belowCost" />
      </span>
    );
  return <span>{pctBr(value)}</span>;
}

export default function Products() {
  // busca, filtros, ordem e página (spec 027): a ordem e os filtros valem para a lista inteira, no servidor;
  // só a resposta da última busca entra (spec 049)
  const q = useListQuery({ category: "", active: "", in_stock: "" });
  const query = useApi<Page<Product>>(`products?${q.queryString}`);
  const categoriesQuery = useApi<Page<Category>>("categories");
  const data = query.data;
  const categories = categoriesQuery.data?.results ?? null;
  const error = query.error || categoriesQuery.error;
  const [editing, setEditing] = useState<Product | null | undefined>(undefined);
  // copiar produto (spec 070)
  const [copying, setCopying] = useState<Product | null>(null);
  const edit = (p: Product | null) => { setCopying(null); setEditing(p); };
  const copy = (p: Product) => { setViewing(null); setLinkClosed(true); setEditing(null); setCopying(p); };
  const [picked, setViewing] = useState<Product | null>(null);
  // atalho de outra tela (painel, spec 045): /produtos?ver=<id> abre a janela do produto
  const linkedId = useSyncExternalStore(semAssinatura, () => new URLSearchParams(window.location.search).get("ver"), () => null);
  const linked = useApi<Product>(linkedId ? `products/${linkedId}` : null);
  const [linkClosed, setLinkClosed] = useState(false);
  // vindo da tela Escanear (spec 074): /produtos?novo=1&gtin=<código>&voltar=escanear abre o produto novo com o código;
  // ao salvar, volta para a compra dele
  const fromScan = useSyncExternalStore(semAssinatura, () => {
    const p = new URLSearchParams(window.location.search);
    return p.get("novo") === "1" ? `${p.get("gtin") ?? ""}|${p.get("voltar") ?? ""}` : null;
  }, () => null);
  const [scanGtin, scanBack] = fromScan ? fromScan.split("|") : ["", ""];
  const [scanClosed, setScanClosed] = useState(false);
  const router = useRouter();
  const formFor = editing !== undefined ? editing : fromScan && !scanClosed ? null : undefined;
  const viewing = picked ?? (linkClosed ? null : linked.data);
  const load = query.reload;
  const [showCategories, setShowCategories] = useState(false);
  function productActions(p: Product, text: boolean) {
    return (
      <>
        <ListAction showText={text} kind="edit" label="Editar produto" onClick={() => edit(p)} />
        <ListAction showText={text} kind="copy" label="Copiar produto (outra cor ou modelo)" onClick={() => copy(p)} />
        <ListAction showText={text} kind="photos" label="Fotos e anúncios" href={`/anuncios?product=${p.id}`} />
        {/* atalhos da janela do produto (spec 051): vender, repor e ver as vendas dele */}
        {text && (
          <>
            {p.active && (
              <ListAction showText kind="sell" label="Vender" href={`/vendas?nova=1&produto=${p.id}`} />
            )}
            {p.is_kit ? null : p.printing ? (
              <ListAction showText kind="produce" label="Registrar produção"
                href={`/entradas?nova=1&produto=${p.id}&origem=producao`} />
            ) : (
              <ListAction showText kind="buy" label="Registrar compra"
                href={`/entradas?nova=1&produto=${p.id}&origem=compra`} />
            )}
            <ListAction showText kind="sales" label="Ver pedidos" href={`/vendas?produto=${p.id}`} />
          </>
        )}
      </>
    );
  }
  return (
    <>
      <PageHeader
        title="Produtos"
        description="O custo de referência sugere novas compras ou produções. Alterá-lo não muda o estoque já adquirido."
        actions={<>
          <Button onClick={() => edit(null)}>Novo produto</Button>
          {/* categorias de produto dentro de Produtos, como as de insumo e de caixa (spec 051) */}
          <Button variant="outline" aria-expanded={showCategories} onClick={() => setShowCategories(!showCategories)}>
            {showCategories ? "Fechar categorias" : "Gerenciar categorias"}
          </Button>
        </>}
      />
      {showCategories && (
        <Card className="mb-6">
          <CategoriesPanel onChanged={categoriesQuery.reload} />
        </Card>
      )}
      <ErrorMessage message={error} />
      {viewing && (
        <DetailDialog
          title={viewing.name}
          subtitle={[viewing.sku, viewing.gtin].filter(Boolean).join(" · ")}
          onClose={() => { setViewing(null); setLinkClosed(true); }}
          actions={productActions(viewing, true)}
        >
          <DetailList
            items={[
              ["Categoria", viewing.category_name],
              ["Marca", viewing.brand],
              ["Modelo", viewing.model],
              ["Peso", viewing.weight_g ? `${viewing.weight_g} g` : ""],
              ...(viewing.is_kit
                ? ([
                    ["Peças do kit", (viewing.kit_parts || []).map((l) =>
                      `${l.quantity}× ${l.part_name} (${l.part_quantity} em estoque, ${brl(l.part_cost)} cada)`).join("; ")],
                    ["Custo do kit (soma das peças)", brl(viewing.average_cost)],
                    ["Preço de venda", brl(viewing.sale_price)],
                    ["Dá para montar", <StockQuantity key="q" quantity={viewing.quantity} />],
                  ] as [string, React.ReactNode][])
                : ([
                    ["Custo de referência", brl(viewing.cost_price)],
                    ["Custo médio unitário do estoque", viewing.quantity > 0 ? brl(viewing.average_cost) : "—"],
                    ["Valor em estoque", brl(viewing.stock_value)],
                    ["Preço de venda", brl(viewing.sale_price)],
                    ["Estoque", <StockQuantity key="q" quantity={viewing.quantity} />],
                  ] as [string, React.ReactNode][])),
              [
                "Composição da peça",
                [
                  ...(viewing.printing?.filaments || []).map((l) => `${Number(l.grams)} g ${l.filament_name}`),
                  ...(viewing.printing?.components || []).map(
                    (l) => `${l.quantity}× ${l.supply_name} (${brl(l.unit_cost)} cada)`,
                  ),
                ].join(", "),
              ],
              [
                "Embalagem padrão",
                (viewing.default_supplies || []).map((l) => `${l.quantity}× ${l.supply_name}`).join(", "),
              ],
              ["Situação", viewing.active ? "Ativo" : "Inativo"],
              ["Margem antes de taxas", viewing.margin == null ? "Sem preço" : `${pctBr(viewing.margin)}${Number(viewing.margin) < 0 ? " (abaixo do custo)" : ""}`],
              ["Ritmo de venda", coverageText({ quantity: viewing.quantity, sold_60d: viewing.sold_60d ?? 0, days_left: viewing.days_left ?? null })],
            ]}
          />
          {viewing.description && <p className="text-sm whitespace-pre-line">{viewing.description}</p>}
          <ProductSalesChart productId={viewing.id} />
        </DetailDialog>
      )}
      {formFor !== undefined && categories && (
        <ProductForm
          key={formFor?.id || (copying ? `copy-${copying.id}` : "new")}
          product={formFor}
          source={copying}
          initialGtin={editing === undefined ? scanGtin : undefined}
          categories={categories}
          done={(saved) => {
            if (editing === undefined && scanBack === "escanear" && saved.gtin) {
              router.push(`/escanear?gtin=${encodeURIComponent(saved.gtin)}`);
              return;
            }
            setScanClosed(true);
            setEditing(undefined);
            setCopying(null);
            load();
          }}
          cancel={() => { setScanClosed(true); setEditing(undefined); setCopying(null); }}
        />
      )}
      <Card>
        <ListToolbar activeCount={q.activeFilterCount}>
          <SearchBox
            value={q.search}
            onChange={q.setSearch}
            placeholder="Nome, código, marca, modelo ou categoria…"
          />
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
            label="Estoque"
            value={q.filters.in_stock}
            onChange={(v) => q.setFilter("in_stock", v)}
            options={[["true", "Com saldo"], ["false", "Sem saldo"]]}
          />
          <SortSelect columns={productColumns} sort={q.sort} onChange={q.setSort} />
          <ClearFilters visible={q.hasActiveFilters} onClick={q.clear} />
        </ListToolbar>
        {!data ? (
          <ListSkeleton label="Carregando catálogo…" />
        ) : !data.results.length ? (
          q.hasActiveFilters ? <Empty onClear={q.clear} /> : (
            <Empty action={<Button size="sm" onClick={() => edit(null)}>Cadastrar produto</Button>}>Nenhum produto ainda.</Empty>
          )
        ) : (
          <div className="overflow-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <SortableTh label="Produto" sortKey="name" sort={q.sort} onSort={q.toggleSort} />
                  <SortableTh label="Categoria" sortKey="category__name" sort={q.sort} onSort={q.toggleSort} className="col-secondary" />
                  <SortableTh label="Custo de referência" sortKey="cost_price" sort={q.sort} onSort={q.toggleSort} className="col-secondary" />
                  <SortableTh label="Preço" sortKey="sale_price" sort={q.sort} onSort={q.toggleSort} />
                  <SortableTh label="Margem (antes de taxas)" sortKey="margin" sort={q.sort} onSort={q.toggleSort} />
                  <SortableTh label="Estoque" sortKey="stock__quantity" sort={q.sort} onSort={q.toggleSort} />
                  <th className="col-secondary">Custo médio do estoque</th>
                  <SortableTh label="Status" sortKey="active" sort={q.sort} onSort={q.toggleSort} />
                  <th>
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.results.map((p) => (
                  <tr key={p.id} {...rowOpen(() => setViewing(p), linhaDeEstoque(p.quantity))}>
                    <td data-role="title">
                      <div className="flex items-start gap-3">
                        <ProductThumb imageId={p.cover_image} />
                        <div className="min-w-0">
                          <RowTitle onOpen={() => setViewing(p)}><strong>{p.name}</strong></RowTitle>
                          <p className="text-xs text-muted-foreground font-normal">
                            {p.sku}
                            {p.gtin ? ` · ${p.gtin}` : ""}
                          </p>
                          {p.is_kit && (
                            <p className="text-xs text-muted-foreground font-normal">Kit: {kitText(p)}</p>
                          )}
                          {(p.brand || p.model) && (
                            <p className="text-xs text-muted-foreground font-normal">
                              {[p.brand, p.model].filter(Boolean).join(" ")}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td data-label="Categoria" className="col-secondary">{p.category_name}</td>
                    <td data-label="Custo de referência" className="money col-secondary">{brl(p.cost_price)}</td>
                    <td data-label="Preço" className="money">{brl(p.sale_price)}</td>
                    <td data-label="Margem (antes de taxas)"><Margin value={p.margin} /></td>
                    <td data-label="Estoque"><StockQuantity quantity={p.quantity} /></td>
                    <td data-label="Custo médio do estoque" className="money col-secondary">
                      <div className="cell-stack">
                        {p.quantity > 0 ? brl(p.average_cost) : "—"}
                        {p.quantity > 0 && !p.is_kit && (
                          <p className="text-sm text-muted-foreground">Total {brl(p.stock_value)}</p>
                        )}
                      </div>
                    </td>
                    <td data-label="Status"><StatusBadge status={p.active ? "active" : "inactive"} /></td>
                    <td data-role="actions">
                      <div className="flex flex-wrap items-center justify-end md:justify-start gap-x-3 gap-y-2">
                      {productActions(p, false)}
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
          noun={["produto", "produtos"]}
          page={q.page}
          hasNext={!!data?.next}
          onPage={q.setPage}
        />
      </Card>
    </>
  );
}
