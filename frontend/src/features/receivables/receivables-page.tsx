"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { type Page } from "@/shared/api/types";
import { brl } from "@/shared/lib/format";
import { useApi } from "@/shared/hooks/use-api";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { ChartCard } from "@/shared/components/charts/chart-card";
import { BarList } from "@/shared/components/charts/bar-list";
import { Empty, ErrorMessage, ListSkeleton, Skeleton } from "@/shared/components/feedback";
import { FilterSelect } from "@/shared/components/list-toolbar";
import { PageHeader } from "@/shared/components/page-header";
import { Pagination } from "@/shared/components/pagination";
import { KpiCard } from "@/features/dashboard/components/kpi-card";
import { diaBr, monthLabel } from "@/features/dashboard/lib";
import { channels, type Sale } from "@/features/sales/types";
import {
  cameInSummary, daysSince, monthName, monthRange, ordersSummary, STAGE_LABELS, type Receivables,
} from "@/features/receivables/lib";

const MonthsChart = dynamic(() => import("@/features/receivables/components/months-chart"), {
  ssr: false, loading: () => <Skeleton className="h-64 w-full" />,
});
const orders = (n: number) => `${n} ${n === 1 ? "pedido" : "pedidos"}`;

/* Recebimentos (spec 067): quanto falta receber, quanto já foi pago e quando o dinheiro entrou. */
export default function ReceivablesPage() {
  const [month, setMonth] = useState("");
  const [channel, setChannel] = useState("");
  const [page, setPage] = useState(1);
  const { data, error } = useApi<Receivables>(`sales/receivables?${new URLSearchParams({ month, channel })}`);
  const range = monthRange(month);
  const list = useApi<Page<Sale>>(`sales?${new URLSearchParams({
    received: "false", channel, ...range, ordering: "sold_on", page: String(page), page_size: "10",
  })}`);
  const filter = (set: (v: string) => void) => (v: string) => { set(v); setPage(1); };
  const which = month ? `dos pedidos de ${monthLabel(month)}` : "de todos os pedidos";
  return (
    <>
      <PageHeader title="Recebimentos" description="Quanto falta receber e quanto já foi pago."
        actions={<Button asChild variant="outline"><Link href="/importacoes">Enviar balanço</Link></Button>}
        howItWorks={<>
          <p>Pedido da Shopee só conta como pago quando ela paga. Quem diz isso é o <strong>Balanço</strong>, enviado em Importações.</p>
          <p>Antes do pagamento, o valor é o previsto na planilha de pedidos. A Shopee costuma pagar alguns centavos a menos, e o pedido é
            acertado quando o pagamento chega.</p>
        </>} />
      <div className="flex flex-wrap gap-3 mb-5">
        <FilterSelect label="Mês do pedido" value={month} onChange={filter(setMonth)} options={(data?.months ?? (month ? [month] : [])).map((m) => [m, monthLabel(m)])} />
        <FilterSelect label="Canal" value={channel} onChange={filter(setChannel)} options={Object.entries(channels)} />
      </div>
      <ErrorMessage message={error || list.error} />
      {!data ? !error && <ListSkeleton label="Carregando…" /> : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            <div className="col-span-full lg:col-span-1 *:h-full">
              <KpiCard title="A receber" value={brl(data.pending)} variation={`${orders(data.pending_count)}, ${which}`} />
            </div>
            <KpiCard title="Já pago" value={brl(data.received)} variation={`${orders(data.received_count)}, ${which}`} />
            <KpiCard title={`Entrou em ${monthLabel(data.came_in_month)}`} value={brl(data.came_in)} variation="pela data do pagamento" />
          </div>
          {data.stages.length > 0 && (
            <Card>
              <h2 className="mb-3">Onde está o que falta receber</h2>
              <BarList rows={data.stages.map((s) => ({ key: s.stage, label: STAGE_LABELS[s.stage], value: s.total, support: orders(s.count) }))} />
            </Card>
          )}
          <div className="grid gap-5 xl:grid-cols-2">
            <ChartCard title="Pedidos de cada mês: pago e a receber" subtitle="Líquido, pelo mês do pedido, últimos 12 meses · * mês em andamento"
              summary={ordersSummary(data.monthly)}
              empty={data.monthly.some((m) => Number(m.received) || Number(m.pending)) ? null : "Nenhum pedido nos últimos 12 meses."}
              table={
                <table className="text-sm">
                  <thead><tr><th>Mês</th><th className="text-right">Já pago</th><th className="text-right">A receber</th></tr></thead>
                  <tbody>{data.monthly.map((m) => (
                    <tr key={m.month}><td>{monthName(m)}</td><td className="money text-right">{brl(m.received)}</td><td className="money text-right">{brl(m.pending)}</td></tr>
                  ))}</tbody>
                </table>
              }>
              <MonthsChart monthly={data.monthly} series={[
                { key: "received", label: "Já pago", color: "var(--chart-2)" }, { key: "pending", label: "A receber", color: "var(--chart-1)" },
              ]} />
            </ChartCard>
            <ChartCard title="Dinheiro que entrou por mês" subtitle="Pela data do pagamento, últimos 12 meses · * mês em andamento"
              summary={cameInSummary(data.monthly)}
              empty={data.monthly.some((m) => Number(m.came_in)) ? null : "Nenhum pagamento nos últimos 12 meses."}
              table={
                <table className="text-sm">
                  <thead><tr><th>Mês</th><th className="text-right">Entrou</th></tr></thead>
                  <tbody>{data.monthly.map((m) => <tr key={m.month}><td>{monthName(m)}</td><td className="money text-right">{brl(m.came_in)}</td></tr>)}</tbody>
                </table>
              }>
              <MonthsChart monthly={data.monthly} series={[{ key: "came_in", label: "Entrou", color: "var(--chart-2)" }]} />
            </ChartCard>
          </div>
          <Card>
            <h2>Pedidos a receber</h2>
            {!list.data ? !list.error && <ListSkeleton /> : !list.data.results.length ? <Empty>Nada a receber {which}.</Empty> : (
              <div className="overflow-auto">
                <table className="data-table">
                  <thead><tr><th>Pedido</th><th>Canal</th><th>Data</th><th>Há quantos dias</th><th>A receber</th></tr></thead>
                  <tbody>
                    {list.data.results.map((s) => (
                      <tr key={s.id}>
                        <td data-role="title">{s.reference || "Sem referência"}</td>
                        <td data-label="Canal">{channels[s.channel] || s.channel}</td>
                        <td data-label="Data">{diaBr(s.sold_on)}</td>
                        <td data-label="Há quantos dias">{daysSince(s.sold_on, new Date())}</td>
                        <td data-label="A receber" className="money">{brl(s.net)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Pagination count={list.data?.count || 0} noun={["pedido", "pedidos"]} page={page} hasNext={!!list.data?.next} onPage={setPage} />
          </Card>
        </div>
      )}
    </>
  );
}
