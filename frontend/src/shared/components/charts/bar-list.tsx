import Link from "next/link";
import { brl } from "@/shared/lib/format";

/* Barras horizontais em HTML (spec 045): o rótulo fica em cima da barra, então nunca é cortado em tela estreita;
   o valor vem escrito na ponta e a linha de apoio traz o lucro. A barra começa em zero e o comprimento é
   proporcional ao maior valor da lista. */
export type BarRow = {
  key: string;
  label: string;
  href?: string;
  value: string;
  support?: string;
  /* neutral: linha de apoio em cinza (ex.: "A classificar" no Caixa, spec 053) */
  tone?: "accent" | "neutral";
  /* ação na linha (ex.: filtrar a lista por "A classificar") */
  onSelect?: () => void;
};

export function BarList({ rows }: { rows: BarRow[] }) {
  const max = Math.max(...rows.map((r) => Number(r.value)), 0);
  return (
    <ul className="item-list">
      {rows.map((r) => {
        const width = max > 0 ? Math.max((Number(r.value) / max) * 100, 1) : 0;
        return (
          <li key={r.key} className="min-w-0">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              {r.href ? (
                <Link href={r.href} className="item-title inline-block min-h-6 leading-6 underline truncate">{r.label}</Link>
              ) : r.onSelect ? (
                <button type="button" onClick={r.onSelect} className="item-title min-h-6 underline truncate text-left">{r.label}</button>
              ) : (
                <span className="item-title truncate">{r.label}</span>
              )}
              <span className="money shrink-0">{brl(r.value)}</span>
            </div>
            <div className="h-3 rounded-sm bg-muted mt-1">
              <div className="h-3 rounded-sm" style={{ width: `${width}%`, background: r.tone === "neutral" ? "var(--muted-foreground)" : "var(--chart-1)" }} />
            </div>
            {r.support && <p className="text-sm text-muted-foreground mt-1">{r.support}</p>}
          </li>
        );
      })}
    </ul>
  );
}
