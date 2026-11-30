"use client";
import { useEffect, useState } from "react";
import { useApi } from "@/shared/hooks/use-api";
import { api } from "@/shared/api/client";
import { type Category } from "@/features/catalog/types";
import { type Page } from "@/shared/api/types";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { FormActions } from "@/shared/components/form-actions";
import { ErrorMessage, Empty, ListSkeleton } from "@/shared/components/feedback";
import { Field } from "@/shared/components/fields";
import { useClientList } from "@/shared/hooks/use-list-query";
import {
  ClearFilters, FilterSelect, ListToolbar, SearchBox, SortSelect,
} from "@/shared/components/list-toolbar";
import { SortableTh } from "@/shared/components/sortable-th";
import { type SortColumn } from "@/shared/lib/list";
import { ListAction } from "@/shared/components/list-action";
import { DetailDialog, DetailList, RowTitle, rowOpen } from "@/shared/components/detail-dialog";

function CategoryForm({
  category,
  done,
  cancel,
}: {
  category: Category | null;
  done: () => void;
  cancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // com produtos dentro, o backend não deixa mudar o uso dos parâmetros 3D
  const locked = !!category && category.products_count > 0;
  // o formulário abre no topo da página: com a lista longa, leva a tela até ele
  useEffect(() => {
    document.getElementById("form-categoria")?.scrollIntoView({ block: "start" });
  }, []);
  return (
    <Card id="form-categoria" className="mb-6">
      <h2>{category ? "Editar categoria" : "Nova categoria"}</h2>
      <ErrorMessage message={error} />
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          const f = new FormData(e.currentTarget);
          const payload: Record<string, unknown> = {
            name: f.get("name"),
            active: f.get("active") === "on",
          };
          if (!locked) payload.uses_printing_profile = f.get("uses_printing_profile") === "on";
          try {
            await api(`categories${category ? `/${category.id}` : ""}`, {
              method: category ? "PATCH" : "POST",
              body: JSON.stringify(payload),
            });
            done();
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="grid md:grid-cols-2 gap-4">
          <Field
            name="name"
            label="Nome da categoria"
            value={category?.name}
            required
            maxLength={100}
          />
        </div>
        <label className="flex items-center gap-2 mt-5">
          <input
            type="checkbox"
            name="uses_printing_profile"
            defaultChecked={category?.uses_printing_profile ?? false}
            disabled={locked}
          />
          Produção de impressão 3D (produtos dela usam os parâmetros de filamento, energia e tempo)
        </label>
        {locked && (
          <p className="mt-1 text-sm text-muted-foreground">
            Esta categoria já tem produtos, então essa opção não pode mais ser alterada.
          </p>
        )}
        <label className="flex items-center gap-2 my-5">
          <input type="checkbox" name="active" defaultChecked={category?.active ?? true} />
          Categoria ativa
        </label>
        <FormActions>
          <Button disabled={busy}>{busy ? "Salvando…" : "Salvar categoria"}</Button>
          <Button type="button" variant="outline" onClick={cancel} disabled={busy}>
            Cancelar
          </Button>
        </FormActions>
      </form>
    </Card>
  );
}

const columns: SortColumn[] = [
  { key: "name", label: "Categoria", kind: "text" },
  { key: "uses_printing_profile", label: "Parâmetros 3D", kind: "text" },
  { key: "products_count", label: "Produtos", kind: "number" },
  { key: "active", label: "Status", kind: "text" },
];

/* Categorias de produto (spec 051): o mesmo painel em Produtos ("Gerenciar categorias") e na rota /categorias,
   como as categorias de insumo e de caixa. `onChanged` avisa quem abriu, para recarregar a lista de categorias. */
export function CategoriesPanel({ onChanged }: { onChanged?: () => void }) {
  // só a resposta da última chamada entra (spec 049)
  const query = useApi<Page<Category>>("categories");
  const data = query.data;
  const error = query.error;
  const [editing, setEditing] = useState<Category | null | undefined>(undefined);
  const [viewing, setViewing] = useState<Category | null>(null);
  const list = useClientList(data?.results ?? null, {
    texts: (c) => [c.name],
    filters: {
      status: (c, v) => (v === "active" ? c.active : !c.active),
      printing: (c, v) => (v === "yes" ? c.uses_printing_profile : !c.uses_printing_profile),
    },
    getters: {
      name: (c) => c.name,
      uses_printing_profile: (c) => c.uses_printing_profile,
      products_count: (c) => c.products_count,
      active: (c) => c.active,
    },
  });
  const load = () => {
    query.reload();
    onChanged?.();
  };
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h2>Categorias de produto</h2>
        <Button size="sm" onClick={() => setEditing(null)}>Nova categoria</Button>
      </div>
      <p className="text-sm text-muted-foreground mb-3">
        Agrupam os produtos. Categoria não se apaga: desative para tirá-la da lista de escolha, e os produtos que já
        estão nela continuam.
      </p>
      <ErrorMessage message={error} />
      {viewing && (
        <DetailDialog
          title={viewing.name}
          subtitle="Categoria de produtos"
          onClose={() => setViewing(null)}
          actions={<ListAction showText kind="edit" label="Editar categoria" onClick={() => setEditing(viewing)} />}
        >
          <DetailList
            items={[
              ["Parâmetros 3D", viewing.uses_printing_profile ? "Sim" : "Não"],
              ["Produtos", String(viewing.products_count)],
              ["Situação", viewing.active ? "Ativa" : "Inativa"],
              ["Criada em", new Date(viewing.created_at).toLocaleDateString("pt-BR")],
            ]}
          />
        </DetailDialog>
      )}
      {editing !== undefined && (
        <CategoryForm
          key={editing?.id || "new"}
          category={editing}
          done={() => {
            setEditing(undefined);
            load();
          }}
          cancel={() => setEditing(undefined)}
        />
      )}
      <Card>
        {data && data.results.length > 0 && (
          <ListToolbar activeCount={list.activeFilterCount}>
            <SearchBox value={list.search} onChange={list.setSearch} placeholder="Nome da categoria…" />
            <FilterSelect
              label="Situação"
              value={list.filters.status ?? ""}
              onChange={(v) => list.setFilter("status", v)}
              options={[["active", "Ativas"], ["inactive", "Inativas"]]}
            />
            <FilterSelect
              label="Parâmetros 3D"
              value={list.filters.printing ?? ""}
              onChange={(v) => list.setFilter("printing", v)}
              options={[["yes", "Usa parâmetros 3D"], ["no", "Não usa"]]}
            />
            <SortSelect columns={columns} sort={list.sort} onChange={list.setSort} />
            <ClearFilters visible={list.hasActiveFilters} onClick={list.clear} />
          </ListToolbar>
        )}
        {!data ? (
          <ListSkeleton rows={3} label="Carregando categorias…" />
        ) : !data.results.length ? (
          <Empty action={<Button size="sm" onClick={() => setEditing(null)}>Cadastrar categoria</Button>}>Nenhuma categoria ainda.</Empty>
        ) : !list.visible?.length ? (
          <Empty onClear={list.clear} />
        ) : (
          <div className="overflow-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <SortableTh label="Categoria" sortKey="name" sort={list.sort} onSort={list.toggle} />
                  <SortableTh label="Parâmetros 3D" sortKey="uses_printing_profile" sort={list.sort} onSort={list.toggle} />
                  <SortableTh label="Produtos" sortKey="products_count" sort={list.sort} onSort={list.toggle} />
                  <SortableTh label="Status" sortKey="active" sort={list.sort} onSort={list.toggle} />
                  <th>
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.visible.map((c) => (
                  <tr key={c.id} {...rowOpen(() => setViewing(c))}>
                    <td data-role="title">
                      <RowTitle onOpen={() => setViewing(c)}><strong>{c.name}</strong></RowTitle>
                    </td>
                    <td data-label="Parâmetros 3D">{c.uses_printing_profile ? "Sim" : "Não"}</td>
                    <td data-label="Produtos">{c.products_count}</td>
                    <td data-label="Status">{c.active ? "Ativa" : "Inativa"}</td>
                    <td data-role="actions">
                      <ListAction kind="edit" label="Editar categoria" onClick={() => setEditing(c)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
