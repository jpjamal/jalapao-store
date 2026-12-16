import { brl } from "@/shared/lib/format";
import { type CompositionPart } from "@/shared/lib/composition";

/* Barra de composição (spec 053): um total repartido numa barra só, de zero ao total, da esquerda para a direita.
   Dentro da parte que cabe, a porcentagem; todas as partes também na legenda, na mesma ordem, com valor e
   porcentagem (nunca só cor). Prejuízo fica depois da marca do preço, com o nome escrito. `scale` deixa duas barras
   na mesma escala (comparar canais). Em HTML: uma barra não precisa de biblioteca de gráfico. */
const TONE: Record<CompositionPart["kind"], [bg: string, fg: string]> = {
  cost: ["var(--comp-cost)", "var(--comp-cost-fg)"],
  fee: ["var(--comp-fee)", "var(--comp-fee-fg)"],
  profit: ["var(--comp-profit)", "var(--comp-profit-fg)"],
  loss: ["var(--comp-loss)", "var(--comp-loss-fg)"],
};

const pct = (value: number, total: number) =>
  total > 0 ? `${((value / total) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%` : "—";

/* taxas seguidas alternam de tom, para a divisa aparecer */
function tones(parts: CompositionPart[]) {
  let fees = 0;
  return parts.map((p) => {
    if (p.kind !== "fee") return TONE[p.kind];
    fees += 1;
    return fees % 2 === 0 ? (["var(--comp-fee2)", "var(--comp-fee2-fg)"] as [string, string]) : TONE.fee;
  });
}

export function CompositionBar({
  label,
  parts,
  total,
  scale,
  totalLabel = "Preço",
}: {
  label?: string;
  parts: CompositionPart[];
  /* o total que as partes repartem (preço de venda, preço sugerido) */
  total: number;
  /* fundo de escala comum quando há duas barras; padrão: o maior entre o total e o que as partes somam */
  scale?: number;
  totalLabel?: string;
}) {
  const sum = parts.reduce((t, p) => t + p.value, 0);
  const max = Math.max(scale ?? 0, total, sum);
  const colors = tones(parts);
  const hasLoss = parts.some((p) => p.kind === "loss");
  return (
    <div className="min-w-0">
      {label && <p className="font-[family-name:var(--font-display)] font-semibold text-sm mb-1">{label}</p>}
      <div className="relative">
        <div className="flex h-10 w-full gap-[2px]" aria-hidden="true">
          {parts.map((p, i) => {
            const width = max > 0 ? (p.value / max) * 100 : 0;
            const [bg, fg] = colors[i];
            return (
              <div
                key={p.label}
                className="flex h-full items-center justify-center overflow-hidden rounded-sm text-sm font-semibold font-[family-name:var(--font-display)]"
                style={{
                  width: `${width}%`,
                  background: bg,
                  color: fg,
                  // prejuízo também em listras: não depende só da cor
                  backgroundImage: p.kind === "loss"
                    ? "repeating-linear-gradient(135deg, transparent 0 6px, rgb(0 0 0 / 0.18) 6px 9px)"
                    : undefined,
                }}
              >
                {/* lucro e prejuízo com o nome escrito quando cabe: o destaque não depende só da cor (as cores
                    neutras e o verde se confundem para daltônicos, medido no verificador de paleta) */}
                {(p.kind === "profit" || p.kind === "loss") && width >= 24
                  ? `${p.label} ${pct(p.value, total)}`
                  : width >= 12 ? pct(p.value, total) : ""}
              </div>
            );
          })}
        </div>
        {/* marca do preço: só faz sentido quando a barra passa dele (prejuízo) ou na comparação */}
        {max > total && total > 0 && (
          <div
            aria-hidden="true"
            className="absolute -top-1 -bottom-1 w-0.5 bg-foreground"
            style={{ left: `calc(${(total / max) * 100}% - 1px)` }}
          />
        )}
      </div>
      <ul className="mt-2 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2" role="list">
        {parts.map((p, i) => (
          <li key={p.label} className="flex items-baseline gap-2 min-w-0">
            <span aria-hidden="true" className="inline-block size-3 shrink-0 rounded-sm translate-y-0.5"
              style={{ background: colors[i][0] }} />
            <span className={p.kind === "profit" || p.kind === "loss" ? "font-semibold" : ""}>{p.label}</span>
            <span className="money ml-auto shrink-0 whitespace-nowrap">{p.kind === "loss" ? `−${brl(p.value)}` : brl(p.value)}</span>
            <span className="text-muted-foreground w-12 text-right">{pct(p.value, total)}</span>
          </li>
        ))}
      </ul>
      {hasLoss && (
        <p className="text-sm mt-1">
          <strong>Prejuízo:</strong> custo e taxas passam do {totalLabel.toLowerCase()} (a linha vertical marca o{" "}
          {totalLabel.toLowerCase()}).
        </p>
      )}
    </div>
  );
}

/* Tabela com os mesmos números, para "Ver como tabela". */
export function CompositionTable({ parts, total, totalLabel = "Preço" }: {
  parts: CompositionPart[];
  total: number;
  totalLabel?: string;
}) {
  return (
    <table className="text-sm">
      <thead>
        <tr><th>Parte</th><th className="text-right">Valor</th><th className="text-right">% do {totalLabel.toLowerCase()}</th></tr>
      </thead>
      <tbody>
        {parts.map((p) => (
          <tr key={p.label}>
            <td>{p.label}</td>
            <td className="money text-right">{p.kind === "loss" ? `−${brl(p.value)}` : brl(p.value)}</td>
            <td className="text-right">{pct(p.value, total)}</td>
          </tr>
        ))}
        <tr><td className="font-semibold">{totalLabel}</td><td className="money text-right font-semibold">{brl(total)}</td><td className="text-right">100%</td></tr>
      </tbody>
    </table>
  );
}
