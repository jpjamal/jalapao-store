"use client";
import { useState } from "react";
import {
  Bar, CartesianGrid, ComposedChart, LabelList, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { brl } from "@/shared/lib/format";
import { brlCurto, monthLabel } from "@/features/dashboard/lib";
import { type CashMonth, saldoTexto } from "@/features/finance/charts";

/* Entradas e saídas por mês, 12 meses (spec 053): colunas pareadas e o saldo do mês escrito acima, com sinal (não só
   cor). Em tela estreita o saldo sai de cima das colunas (não cabe) e fica no "Ver como tabela" e na dica. */
export default function CashMonthlyChart({ monthly }: { monthly: CashMonth[] }) {
  const [largura, setLargura] = useState(0);
  const data = monthly.map((m) => ({
    mes: `${monthLabel(m.month)}${m.partial ? "*" : ""}`,
    Entradas: Number(m.in_total),
    Saídas: Number(m.out_total),
    topo: Math.max(Number(m.in_total), Number(m.out_total)),
    saldo: saldoTexto(m.balance, true),
  }));
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%" onResize={(w) => setLargura(w)}>
        <ComposedChart data={data} margin={{ top: 24, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="mes" tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} interval="preserveStartEnd"
            tickLine={false} axisLine={{ stroke: "var(--border)" }} />
          <YAxis tickFormatter={brlCurto} width={76} tick={{ fill: "var(--muted-foreground)", fontSize: 14 }}
            tickLine={false} axisLine={false} />
          <ReferenceLine y={0} stroke="var(--muted-foreground)" />
          <Tooltip
            formatter={(v, nome) => (nome === "topo" ? null : brl(Number(v)))}
            labelFormatter={(rotulo, itens) => `${rotulo} · saldo ${itens?.[0]?.payload?.saldo ?? ""}`}
            contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", color: "var(--foreground)" }}
            cursor={{ fill: "var(--muted)" }}
          />
          <Legend verticalAlign="top" align="left" height={28} wrapperStyle={{ fontSize: 14 }} />
          <Bar dataKey="Entradas" fill="var(--chart-2)" radius={[2, 2, 0, 0]} />
          <Bar dataKey="Saídas" fill="var(--chart-1)" radius={[2, 2, 0, 0]} />
          {/* linha invisível no topo da coluna mais alta: só para pôr o saldo do mês em cima do par */}
          <Line dataKey="topo" stroke="none" dot={false} activeDot={false} isAnimationActive={false} legendType="none">
            {largura >= 560 && (
              <LabelList dataKey="saldo" position="top" fill="var(--foreground)" fontSize={12} />
            )}
          </Line>
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
