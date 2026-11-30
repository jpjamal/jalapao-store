"use client";
import { Children, isValidElement, useEffect, useId, useRef, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { directionLabel, type Sort, type SortColumn } from "@/shared/lib/list";

/* Barra acima de cada listagem (spec 027): busca, filtros, período e "Ordenar por", iguais em todas as telas.
   No celular (abaixo de 768 px) só a busca fica à vista; o resto abre pelo botão "Filtros (n)", no mesmo lugar, com
   o foco no primeiro filtro (spec 047). No computador, tudo numa linha, como antes. */
export function ListToolbar({ children, activeCount = 0 }: { children: React.ReactNode; activeCount?: number }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const items = Children.toArray(children);
  const search = items.filter((c) => isValidElement(c) && c.type === SearchBox);
  const rest = items.filter((c) => !(isValidElement(c) && c.type === SearchBox));

  useEffect(() => {
    if (open) panel.current?.querySelector<HTMLElement>("input, select, button")?.focus();
  }, [open]);

  return (
    <div className="flex flex-wrap items-end gap-3 mb-5">
      {search}
      {rest.length > 0 && (
        <>
          <Button
            type="button"
            variant="outline"
            className="md:hidden"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen(!open)}
          >
            <SlidersHorizontal size={16} aria-hidden />
            {activeCount ? `Filtros (${activeCount})` : "Filtros"}
          </Button>
          <div id={panelId} ref={panel} className={open ? "contents" : "hidden md:contents"}>
            {rest}
          </div>
        </>
      )}
    </div>
  );
}

export function SearchBox({
  value,
  onChange,
  label = "Buscar",
  placeholder = "Buscar…",
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
}) {
  const id = useId();
  return (
    <div className="grow sm:grow-0 sm:w-72">
      <label htmlFor={id}>{label}</label>
      <Input
        id={id}
        type="search"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

export function FilterSelect({
  label,
  value,
  onChange,
  options,
  allLabel = "Todos",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: [value: string, label: string][];
  allLabel?: string;
}) {
  const id = useId();
  return (
    <div className="min-w-36">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{allLabel}</option>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}

/* período em dias: "de" e "até" valem o dia inteiro */
export function DateRange({
  from,
  to,
  onFrom,
  onTo,
}: {
  from: string;
  to: string;
  onFrom: (value: string) => void;
  onTo: (value: string) => void;
}) {
  const fromId = useId();
  const toId = useId();
  return (
    <>
      <div>
        <label htmlFor={fromId}>De</label>
        <Input id={fromId} type="date" value={from} max={to || undefined} onChange={(e) => onFrom(e.target.value)} />
      </div>
      <div>
        <label htmlFor={toId}>Até</label>
        <Input id={toId} type="date" value={to} min={from || undefined} onChange={(e) => onTo(e.target.value)} />
      </div>
    </>
  );
}

/* "Ordenar por": o mesmo estado dos cabeçalhos, e a única forma de ordenar no celular */
export function SortSelect({
  columns,
  sort,
  onChange,
}: {
  columns: SortColumn[];
  sort: Sort;
  onChange: (sort: Sort) => void;
}) {
  const id = useId();
  return (
    <div className="min-w-48">
      <label htmlFor={id}>Ordenar por</label>
      <select
        id={id}
        value={sort ? `${sort.key}|${sort.dir}` : ""}
        onChange={(e) => {
          if (!e.target.value) return onChange(null);
          const [key, dir] = e.target.value.split("|");
          onChange({ key, dir: dir as "asc" | "desc" });
        }}
      >
        <option value="">Ordem padrão</option>
        {columns.flatMap((c) =>
          (["asc", "desc"] as const).map((dir) => (
            <option key={`${c.key}|${dir}`} value={`${c.key}|${dir}`}>
              {c.label} ({directionLabel(c.kind, dir)})
            </option>
          )),
        )}
      </select>
    </div>
  );
}

export function ClearFilters({ visible, onClick }: { visible: boolean; onClick: () => void }) {
  if (!visible) return null;
  return (
    <Button type="button" variant="ghost" onClick={onClick}>
      Limpar filtros
    </Button>
  );
}
