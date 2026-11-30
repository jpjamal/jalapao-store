"use client";
import {
  Bar, BarChart, CartesianGrid, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { brl } from "@/shared/lib/format";
import { brlCurto, monthLabel } from "@/features/dashboard/lib";
import { type Dashboard } from "@/features/dashboard/types";

/* Faturamento e lucro por mês, 12 meses (spec 045): colunas agrupadas, eixo em zero, lucro negativo abaixo do zero.
   O mês atual aparece com "*" (parcial). Cores dos tokens do tema, medidas no verificador de paleta. */
export default function MonthlyChart({ monthly }: { monthly: Dashboard["monthly"] }) {
  const data = monthly.map((m) => ({
    mes: `${monthLabel(m.month)}${m.partial ? "*" : ""}`,
    Faturamento: Number(m.gross),
    Lucro: Number(m.profit),
  }));
  return (
    <div className="h-64 sm:h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="mes" tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} interval="preserveStartEnd"
            tickLine={false} axisLine={{ stroke: "var(--border)" }} />
          <YAxis tickFormatter={brlCurto} width={76} tick={{ fill: "var(--muted-foreground)", fontSize: 14 }}
            tickLine={false} axisLine={false} domain={[(min: number) => Math.min(0, min), "auto"]} />
          <ReferenceLine y={0} stroke="var(--muted-foreground)" />
          <Tooltip
            formatter={(v) => brl(Number(v))}
            contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", color: "var(--foreground)" }}
            cursor={{ fill: "var(--muted)" }}
          />
          <Legend verticalAlign="top" align="left" height={28} wrapperStyle={{ fontSize: 14 }} />
          <Bar dataKey="Faturamento" fill="var(--chart-1)" radius={[2, 2, 0, 0]} />
          <Bar dataKey="Lucro" fill="var(--chart-2)" radius={[2, 2, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
