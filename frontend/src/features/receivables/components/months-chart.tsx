"use client";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { brl } from "@/shared/lib/format";
import { brlCurto } from "@/features/dashboard/lib";
import { monthName, type ReceivableMonth } from "@/features/receivables/lib";

/* Colunas por mês (spec 067). Com duas séries elas se empilham: a altura é o total dos pedidos do mês. */
export default function MonthsChart({ monthly, series }: {
  monthly: ReceivableMonth[]; series: { key: "received" | "pending" | "came_in"; label: string; color: string }[];
}) {
  const data = monthly.map((m) => ({ mes: monthName(m), ...Object.fromEntries(series.map((s) => [s.label, Number(m[s.key])])) }));
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="mes" tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} interval="preserveStartEnd"
            tickLine={false} axisLine={{ stroke: "var(--border)" }} />
          <YAxis tickFormatter={brlCurto} width={76} tick={{ fill: "var(--muted-foreground)", fontSize: 14 }} tickLine={false} axisLine={false} />
          <Tooltip formatter={(v) => brl(Number(v))} cursor={{ fill: "var(--muted)" }}
            contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", color: "var(--foreground)" }} />
          {series.length > 1 && <Legend verticalAlign="top" align="left" height={28} wrapperStyle={{ fontSize: 14 }} />}
          {series.map((s) => <Bar key={s.key} dataKey={s.label} stackId="mes" fill={s.color} stroke="var(--card)" strokeWidth={1} maxBarSize={56} />)}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
