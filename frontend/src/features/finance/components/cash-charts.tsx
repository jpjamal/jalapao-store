"use client";
import dynamic from "next/dynamic";
import { useApi } from "@/shared/hooks/use-api";
import { brl } from "@/shared/lib/format";
import { ChartCard } from "@/shared/components/charts/chart-card";
import { BarList } from "@/shared/components/charts/bar-list";
import { Skeleton } from "@/shared/components/feedback";
import { monthLabel } from "@/features/dashboard/lib";
import {
  type CashCharts as Dados, monthlyCashSummary, outflowSummary, saldoTexto,
} from "@/features/finance/charts";

const CashMonthlyChart = dynamic(() => import("@/features/finance/components/cash-monthly-chart"), {
  ssr: false,
  loading: () => <Skeleton className="h-72 w-full" />,
});

/* Gráficos do Caixa (spec 053): como o caixa andou mês a mês e para onde o dinheiro está indo no período escolhido
   nos filtros da lista. "A classificar" fica por último, em cinza, e filtra a lista para classificar. */
export function CashCharts({
  dateFrom,
  dateTo,
  onClassify,
}: {
  dateFrom: string;
  dateTo: string;
  onClassify: (categoryId: string) => void;
}) {
  const params = new URLSearchParams();
  if (dateFrom) params.set("date_from", dateFrom);
  if (dateTo) params.set("date_to", dateTo);
  const { data } = useApi<Dados>(`cash/charts?${params}`);
  const periodo = dateFrom || dateTo
    ? `de ${dateFrom ? dateFrom.split("-").reverse().join("/") : "o início"} a ${dateTo ? dateTo.split("-").reverse().join("/") : "hoje"}`
    : "todo o período (use os filtros de data da lista para escolher outro)";
  if (!data) return <div className="grid gap-5 mt-5"><Skeleton className="h-96" /><Skeleton className="h-64" /></div>;
  const semMovimento = data.monthly.every((m) => !Number(m.in_total) && !Number(m.out_total));
  return (
    // o mensal na largura toda: com 12 pares de colunas, o saldo escrito em cima só cabe assim
    <div className="grid gap-5 mt-5">
      <ChartCard
        title="Entradas e saídas por mês"
        subtitle="Últimos 12 meses, em reais, com o saldo de cada mês · * mês em andamento"
        summary={monthlyCashSummary(data.monthly)}
        empty={semMovimento ? "Nenhum lançamento nos últimos 12 meses." : null}
        table={
          <table className="text-sm">
            <thead><tr><th>Mês</th><th className="text-right">Entradas</th><th className="text-right">Saídas</th><th className="text-right">Saldo</th></tr></thead>
            <tbody>
              {data.monthly.map((m) => (
                <tr key={m.month}>
                  <td>{monthLabel(m.month)}{m.partial ? "*" : ""}</td>
                  <td className="money text-right">{brl(m.in_total)}</td>
                  <td className="money text-right">{brl(m.out_total)}</td>
                  <td className="money text-right">{saldoTexto(m.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        }
      >
        <CashMonthlyChart monthly={data.monthly} />
      </ChartCard>
      <ChartCard
        title="Saídas por categoria"
        subtitle={`Em reais, ${periodo}`}
        summary={outflowSummary(data.outflow_by_category)}
        empty={data.outflow_by_category.length ? null : "Nenhuma saída no período."}
        table={
          <table className="text-sm">
            <thead><tr><th>Categoria</th><th className="text-right">Saídas</th></tr></thead>
            <tbody>
              {data.outflow_by_category.map((r) => (
                <tr key={r.category}><td>{r.category_name}</td><td className="money text-right">{brl(r.total)}</td></tr>
              ))}
            </tbody>
          </table>
        }
      >
        <BarList
          rows={data.outflow_by_category.map((r) => ({
            key: r.category,
            label: r.category_name,
            value: r.total,
            tone: r.is_unclassified ? "neutral" : "accent",
            support: r.is_unclassified ? "Sem categoria: toque no nome para ver e classificar na lista." : undefined,
            onSelect: r.is_unclassified ? () => onClassify(r.category) : undefined,
          }))}
        />
      </ChartCard>
    </div>
  );
}
