"use client";
import { useApi } from "@/shared/hooks/use-api";
import { ChartCard } from "@/shared/components/charts/chart-card";
import { Skeleton } from "@/shared/components/feedback";
import { monthLabel } from "@/features/dashboard/lib";

type SalesByMonth = { months: { month: string; quantity: number; partial: boolean }[]; total: number };

const unidades = (n: number) => `${n} ${n === 1 ? "unidade" : "unidades"}`;
const vendidas = (n: number) => `${unidades(n)} ${n === 1 ? "vendida" : "vendidas"}`;

/* "Vendas por mês" na janela do produto (spec 053): unidades vendidas nos últimos 6 meses, carregado só quando a
   janela abre. Colunas em HTML (são 6), o número escrito em cima de cada uma e o mês em andamento listrado e com
   "*", para não parecer queda. */
export function ProductSalesChart({ productId }: { productId: string }) {
  const { data } = useApi<SalesByMonth>(`products/${productId}/sales-by-month`);
  if (!data) return <Skeleton className="h-56 w-full mt-4" />;
  const max = Math.max(...data.months.map((m) => m.quantity), 0);
  const melhor = data.months.reduce((a, b) => (b.quantity > a.quantity ? b : a), data.months[0]);
  const resumo = data.total
    ? `${vendidas(data.total)} nos últimos 6 meses; o melhor mês foi ${monthLabel(melhor.month)}, com ${unidades(melhor.quantity)}.`
    : "Sem vendas nos últimos 6 meses.";
  return (
    <div className="mt-4">
      <ChartCard
        title="Vendas por mês"
        subtitle={`Unidades vendidas nos últimos 6 meses: ${data.total} · * mês em andamento`}
        summary={resumo}
        empty={data.total ? null : "Sem vendas nos últimos 6 meses."}
        table={
          <table className="text-sm">
            <thead><tr><th>Mês</th><th className="text-right">Unidades</th></tr></thead>
            <tbody>
              {data.months.map((m) => (
                <tr key={m.month}><td>{monthLabel(m.month)}{m.partial ? "*" : ""}</td><td className="text-right">{m.quantity}</td></tr>
              ))}
            </tbody>
          </table>
        }
      >
        <div className="flex h-40 items-end gap-2">
          {data.months.map((m) => (
            <div key={m.month} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
              <span className="text-sm font-semibold">{m.quantity}</span>
              <div
                className="w-full max-w-12 rounded-t-sm"
                style={{
                  height: max ? `${(m.quantity / max) * 100}%` : "0%",
                  minHeight: m.quantity ? 2 : 0,
                  background: "var(--chart-2)",
                  backgroundImage: m.partial
                    ? "repeating-linear-gradient(135deg, transparent 0 5px, rgb(255 255 255 / 0.35) 5px 8px)"
                    : undefined,
                }}
              />
              <span className="text-xs text-muted-foreground">{monthLabel(m.month)}{m.partial ? "*" : ""}</span>
            </div>
          ))}
        </div>
      </ChartCard>
    </div>
  );
}
