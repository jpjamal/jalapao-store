"use client";
import {
  Bar, BarChart, CartesianGrid, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { brl } from "@/shared/lib/format";
import { brlCurto, monthLabel } from "@/features/dashboard/lib";
import { type AdsMonth } from "@/features/marketplaces/types";

/* Gasto com Ads ao lado do lucro que sobrou, mês a mês (spec 063). Mesmo desenho do gráfico do Painel: colunas agrupadas,
   eixo em zero, prejuízo abaixo do zero, "*" no mês em andamento. */
export default function AdsMonthlyChart({ monthly }: { monthly: AdsMonth[] }) {
  const data = monthly.map((m) => ({
    mes: `${monthLabel(m.month)}${m.partial ? "*" : ""}`,
    Ads: Number(m.ads),
    "Lucro depois dos Ads": Number(m.profit_after),
  }));
  return (
    <div className="h-64 sm:h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} maxBarSize={64}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="mes" tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} interval="preserveStartEnd"
            tickLine={false} axisLine={{ stroke: "var(--border)" }} />
          <YAxis tickFormatter={brlCurto} width={76} tick={{ fill: "var(--muted-foreground)", fontSize: 14 }}
            tickLine={false} axisLine={false} domain={[(min: number) => Math.min(0, min), "auto"]} />
          <ReferenceLine y={0} stroke="var(--muted-foreground)" />
          <Tooltip formatter={(v) => brl(Number(v))} cursor={{ fill: "var(--muted)" }}
            contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", color: "var(--foreground)" }} />
          <Legend verticalAlign="top" align="left" height={28} wrapperStyle={{ fontSize: 14 }} />
          <Bar dataKey="Ads" fill="var(--chart-1)" radius={[2, 2, 0, 0]} />
          <Bar dataKey="Lucro depois dos Ads" fill="var(--chart-2)" radius={[2, 2, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
