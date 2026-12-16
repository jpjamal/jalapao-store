"use client";
import { useState } from "react";
import { brl } from "@/shared/lib/format";
import { Card } from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";
import { Empty } from "@/shared/components/feedback";
import { DetailDialog, DetailList, RowTitle, rowOpen } from "@/shared/components/detail-dialog";
import { ClearFilters, ListToolbar, SearchBox, SortSelect } from "@/shared/components/list-toolbar";
import { SortableTh } from "@/shared/components/sortable-th";
import { useClientList } from "@/shared/hooks/use-list-query";
import { type SortColumn } from "@/shared/lib/list";
import { brlOu, percent, plural, productLabel } from "@/features/marketplaces/lib";
import { type ProductResult } from "@/features/marketplaces/types";

const columns: SortColumn[] = [
  { key: "name", label: "Produto", kind: "text" },
  { key: "units", label: "Vendidos", kind: "number" },
  { key: "gross", label: "Faturamento", kind: "number" },
  { key: "before", label: "Lucro antes dos Ads", kind: "number" },
  { key: "ads", label: "Gasto com Ads", kind: "number" },
  { key: "unit", label: "Ads por unidade", kind: "number" },
  { key: "after", label: "Lucro depois dos Ads", kind: "number" },
];

/* Resultado por produto, com todos os números (spec 063). Cores do mesmo anúncio ficam juntas. */
export function ProductResults({ products }: { products: ProductResult[] }) {
  const [open, setOpen] = useState<ProductResult | null>(null);
  const list = useClientList(products, {
    texts: (p) => [p.name, ...p.products],
    getters: {
      name: (p) => p.name, units: (p) => p.units, gross: (p) => p.gross, before: (p) => p.profit_before,
      ads: (p) => p.ads, unit: (p) => p.ads_per_unit, after: (p) => p.profit_after,
    },
  });
  const th = (key: string, className?: string) => {
    const column = columns.find((c) => c.key === key) as SortColumn;
    return <SortableTh label={column.label} sortKey={key} sort={list.sort} onSort={list.toggle} className={className} />;
  };
  return (
    <Card>
      <h2>Resultado por produto</h2>
      <p className="text-sm text-muted-foreground mb-4 max-w-[65ch]">
        Cores do mesmo anúncio ficam na mesma linha, porque a Shopee informa o gasto do anúncio, não de cada cor. Abra o produto
        para ver cliques e retorno.
      </p>
      <ListToolbar>
        <SearchBox value={list.search} onChange={list.setSearch} placeholder="Nome do produto…" />
        <SortSelect columns={columns} sort={list.sort} onChange={list.setSort} />
        <ClearFilters visible={list.hasActiveFilters} onClick={list.clear} />
      </ListToolbar>
      {!list.visible?.length ? (
        list.hasActiveFilters ? <Empty onClear={list.clear} /> : <Empty>Nenhuma venda nem gasto neste período.</Empty>
      ) : (
        <div className="overflow-auto">
          <table className="data-table">
            <thead>
              <tr>
                {th("name")}{th("units")}{th("gross", "col-secondary")}{th("before")}{th("ads")}{th("unit", "col-secondary")}{th("after")}
              </tr>
            </thead>
            <tbody>
              {list.visible.map((p) => (
                <tr key={`${p.name}-${p.products.join()}`} {...rowOpen(() => setOpen(p))}>
                  <td data-role="title">
                    <RowTitle onOpen={() => setOpen(p)}>{productLabel(p)}</RowTitle>
                    {!p.linked && <Badge tone="warning" className="mt-1">Sem produto definido</Badge>}
                  </td>
                  <td data-label="Vendidos">{p.units}</td>
                  <td data-label="Faturamento" className="money col-secondary">{brl(p.gross)}</td>
                  <td data-label="Lucro antes dos Ads" className="money">{brl(p.profit_before)}</td>
                  <td data-label="Gasto com Ads" className="money">
                    <div className="cell-stack">
                      {brl(p.ads)}
                      {p.ads_share && Number(p.ads) > 0 && (
                        <p className="text-sm text-muted-foreground whitespace-normal">{percent(p.ads_share)} do faturamento</p>
                      )}
                    </div>
                  </td>
                  <td data-label="Ads por unidade" className="money col-secondary">{brlOu(p.ads_per_unit)}</td>
                  <td data-label="Lucro depois dos Ads" className="money">
                    <div className="cell-stack">
                      <span className={Number(p.profit_after) < 0 ? "text-destructive font-semibold" : ""}>{brl(p.profit_after)}</span>
                      <p className="text-sm text-muted-foreground whitespace-normal">
                        {Number(p.profit_after) < 0 ? "Prejuízo" : p.margin_after ? `${percent(p.margin_after)} do faturamento` : ""}
                      </p>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && <ProductDetail p={open} onClose={() => setOpen(null)} />}
    </Card>
  );
}

function ProductDetail({ p, onClose }: { p: ProductResult; onClose: () => void }) {
  const clicks = p.clicks;
  const n = (v: number) => v.toLocaleString("pt-BR");
  return (
    <DetailDialog title={p.name} subtitle={p.products.length > 1 ? plural(p.products.length, "produto neste anúncio", "produtos neste anúncio") : undefined}
      onClose={onClose}>
      {p.products.length > 1 && <ul className="text-sm list-disc pl-5">{p.products.map((name) => <li key={name}>{name}</li>)}</ul>}
      <div>
        <h3>Vendas do período</h3>
        <DetailList items={[
          ["Unidades vendidas", p.units],
          ["Vendas", p.orders],
          ["Faturamento", brl(p.gross)],
          ["Lucro antes dos Ads", brl(p.profit_before)],
          ["Gasto com Ads", brl(p.ads)],
          ["Lucro depois dos Ads", brl(p.profit_after)],
          ["Margem depois dos Ads", percent(p.margin_after)],
          ["Ads por unidade vendida", brlOu(p.ads_per_unit)],
          ["Ads sobre o faturamento", percent(p.ads_share)],
        ]} />
      </div>
      <div>
        <h3>O que o relatório de Ads informa</h3>
        <DetailList items={[
          ["Vezes que apareceu", n(p.impressions)],
          ["Cliques", n(clicks)],
          ["Custo por clique", clicks ? brl(Number(p.ads) / clicks) : "—"],
          ["Itens vendidos pelo Ads", n(p.ads_items)],
          ["Valor vendido pelo Ads", brl(p.ads_gmv)],
          ["Retorno (ROAS)", p.roas ? `${Number(p.roas).toLocaleString("pt-BR")} vezes o gasto` : "—"],
        ]} />
        <p className="text-sm text-muted-foreground mt-2">
          A Shopee credita ao Ads também vendas que aconteceram dias depois do clique, então os itens daqui não batem com os
          vendidos no período.
        </p>
      </div>
    </DetailDialog>
  );
}
