import { brl } from "@/shared/lib/format";

/* Ads ao lado do lucro de cada produto (spec 063): duas barras na mesma escala, a partir do zero. Barra de Ads maior que a
   do lucro é prejuízo, e isso também vem escrito. */
export type AdsProfitRow = { key: string; label: string; before: number; ads: number; after: number; support?: string };

const SERIES = [
  { key: "before", label: "Lucro antes dos Ads", color: "var(--chart-2)" },
  { key: "ads", label: "Gasto com Ads", color: "var(--chart-1)" },
] as const;

export function AdsProfitBars({ rows }: { rows: AdsProfitRow[] }) {
  const max = Math.max(0, ...rows.flatMap((r) => [r.before, r.ads]));
  return (
    <>
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm mb-4" aria-label="Legenda">
        {SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-2">
            <span aria-hidden className="size-3 rounded-sm" style={{ background: s.color }} />{s.label}
          </li>
        ))}
      </ul>
      <ul className="item-list">
        {rows.map((r) => (
          <li key={r.key} className="min-w-0">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="item-title truncate">{r.label}</span>
              <span className={`money shrink-0 font-semibold ${r.after < 0 ? "text-destructive" : ""}`}>
                {r.after < 0 ? "Prejuízo" : "Sobrou"} {brl(Math.abs(r.after))}
              </span>
            </div>
            <div className="mt-2 space-y-1">
              {SERIES.map((s) => (
                <div key={s.key} className="h-2.5 rounded-sm bg-muted">
                  <div className="h-2.5 rounded-sm" style={{
                    width: `${max > 0 && r[s.key] > 0 ? Math.max((r[s.key] / max) * 100, 0.5) : 0}%`, background: s.color,
                  }} />
                </div>
              ))}
            </div>
            <p className="text-sm text-muted-foreground mt-1">
              Lucro {brl(r.before)} · Ads {brl(r.ads)}{r.support ? ` · ${r.support}` : ""}
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}
