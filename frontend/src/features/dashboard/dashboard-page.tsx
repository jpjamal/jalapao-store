"use client";
import { Suspense } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useApi } from "@/shared/hooks/use-api";
import { brl } from "@/shared/lib/format";
import { Card } from "@/shared/ui/card";
import { DetailList } from "@/shared/components/detail-dialog";
import { ErrorMessage, Skeleton } from "@/shared/components/feedback";
import { PageHeader } from "@/shared/components/page-header";
import { type Dashboard as Painel } from "@/features/dashboard/types";
import { AvisoAutorizacao, AvisoCertificado } from "@/features/dashboard/components/alerts";
import { PeriodPicker } from "@/features/dashboard/components/period-picker";
import { KpiCard } from "@/features/dashboard/components/kpi-card";
import { ChartCard } from "@/shared/components/charts/chart-card";
import { BarList } from "@/shared/components/charts/bar-list";
import { AttentionList } from "@/features/dashboard/components/attention-list";
import {
  channelSummary, diaBr, monthLabel, monthlySummary, percent, productsSummary, resultAccount, variationText,
} from "@/features/dashboard/lib";

/* Visão geral (spec 045): avisos; o período escolhido, com comparação e gráficos; e a situação de hoje. As contas
   vêm prontas da API; a tela só desenha. O gráfico mensal carrega à parte, para não pesar a primeira tela. */
const MonthlyChart = dynamic(() => import("@/features/dashboard/components/monthly-chart"), {
  ssr: false,
  loading: () => <Skeleton className="h-64 sm:h-72 w-full" />,
});

/* Esqueleto da Visão geral (spec 052): mesmos blocos e alturas dos cartões e do gráfico, para a tela não pular. */
function PainelCarregando() {
  return (
    <div role="status" aria-label="Carregando indicadores…">
      <span className="sr-only">Carregando indicadores…</span>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4 mb-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />)}
      </div>
      <Skeleton className="h-80 w-full" />
    </div>
  );
}

function Tabela({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <table className="data-table">
      <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} data-label={head[j]}>{c}</td>)}</tr>)}</tbody>
    </table>
  );
}

function Periodo({ data }: { data: Painel }) {
  const { current: atual, change: v } = data.metrics;
  const semVenda = atual.count === 0 ? "Nenhum pedido neste período" : null;
  return (
    <>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4 mb-4">
        <KpiCard title="Faturamento" value={brl(atual.gross)} variation={variationText(v.gross_pct)} />
        <KpiCard title="Lucro previsto" value={brl(atual.profit)}
          variation={variationText(v.profit_pct, "pct", "sem base de comparação")} />
        <KpiCard title="Margem" value={percent(atual.margin)} variation={variationText(v.margin_pp, "pp")} />
        <KpiCard title="Pedidos" value={String(atual.count)} variation={variationText(v.count_pct)}
          support={atual.count ? `Ticket médio ${brl(atual.ticket)}` : undefined} />
      </div>
      <div className="grid gap-4">
        <ChartCard title="Faturamento e lucro por mês" subtitle="Últimos 12 meses, em reais · * mês em andamento"
          summary={monthlySummary(data.monthly)}
          table={<Tabela head={["Mês", "Faturamento", "Lucro"]} rows={data.monthly.map((m) => [
            `${monthLabel(m.month)}${m.partial ? " (em andamento)" : ""}`, brl(m.gross), brl(m.profit)])} />}>
          <MonthlyChart monthly={data.monthly} />
        </ChartCard>
        <div className="grid lg:grid-cols-2 gap-4">
          <ChartCard title="Vendas por canal" subtitle="Faturamento do período, em reais" empty={semVenda}
            summary={channelSummary(data.channels)}
            table={<Tabela head={["Canal", "Faturamento", "Lucro", "Pedidos"]} rows={data.channels.map((c) => [
              c.label, brl(c.gross), brl(c.profit), c.count])} />}>
            <BarList rows={data.channels.map((c) => ({
              key: c.channel, label: c.label, value: c.gross,
              support: `Lucro ${brl(c.profit)} · ${c.count} ${c.count === 1 ? "pedido" : "pedidos"}`,
            }))} />
          </ChartCard>
          <ChartCard title="Produtos mais vendidos" subtitle="Os 10 de maior faturamento no período" empty={semVenda}
            summary={productsSummary(data.top_products)}
            footnote="Lucro dos pedidos, já sem taxas, frete e embalagens. Em pedido com vários produtos, esses custos são divididos pelo valor de cada item."
            table={<Tabela head={["Produto", "Faturamento", "Unidades", "Lucro"]} rows={data.top_products.map((p) => [
              p.name, brl(p.gross), p.quantity, brl(p.profit)])} />}>
            <BarList rows={data.top_products.map((p) => ({
              key: p.product_id, label: p.name, href: `/produtos?ver=${p.product_id}`, value: p.gross,
              support: `${p.quantity} ${p.quantity === 1 ? "unidade" : "unidades"} · lucro ${brl(p.profit)}`,
            }))} />
          </ChartCard>
        </div>
      </div>
    </>
  );
}

function Hoje({ data }: { data: Painel }) {
  const t = data.today;
  const cartoes: [string, string, string][] = [
    ["Saldo de caixa", brl(t.cash_balance), "Entradas recebidas menos saídas, desde o início"],
    ["A receber", brl(t.receivable), "Pedidos ainda sem recebimento"],
    ["Estoque a custo", brl(t.stock_value), "Valor das unidades pelo custo médio"],
    ["Resultado do negócio", brl(t.business_result), "Lucro real mais entradas e menos despesas que contam, desde o início"],
    ["Lucro real", brl(t.realized_profit), "Só dos pedidos já recebidos, desde o início"],
  ];
  return (
    <div className="grid lg:grid-cols-[2fr_1fr] gap-4">
      <div className="grid grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
        {cartoes.map(([title, value, help]) => (
          <Card key={title} className="p-3 sm:p-5 min-w-0">
            <p className="text-sm text-muted-foreground mb-1">{title}</p>
            <p style={{ whiteSpace: "normal", overflowWrap: "anywhere" }} className="money text-lg sm:text-2xl mb-1">{value}</p>
            <p className="text-sm text-muted-foreground">{help}</p>
          </Card>
        ))}
        <Card className="col-span-full p-3 sm:p-5 min-w-0">
          <h3 className="mb-3">Do lucro real ao Resultado do negócio</h3>
          <DetailList items={resultAccount(t)} />
        </Card>
      </div>
      <AttentionList attention={data.attention} />
    </div>
  );
}

function Conteudo() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const periodo = params.get("periodo") || (params.get("de") ? "personalizado" : "mes");
  const de = params.get("de") || "";
  const ate = params.get("ate") || "";
  const query = periodo === "personalizado" ? `periodo=personalizado&de=${de}&ate=${ate}` : `periodo=${periodo}`;
  // só a resposta da última chamada entra (spec 049): trocar o período rápido não mostra número velho
  const { data, error, loading } = useApi<Painel>(`dashboard?${query}`);
  const trocar = (next: { periodo: string; de?: string; ate?: string }) => {
    const q = next.periodo === "personalizado" ? `?de=${next.de}&ate=${next.ate}` : next.periodo === "mes" ? "" : `?periodo=${next.periodo}`;
    router.replace(`${pathname}${q}`, { scroll: false });
  };
  return (
    <>
      <PageHeader title="Visão geral" description="O período escolhido, comparado ao anterior, e a situação de hoje." />
      <ErrorMessage message={error} />
      {data?.authorization_alerts?.length ? <AvisoAutorizacao avisos={data.authorization_alerts} /> : null}
      {data?.certificate?.alert && <AvisoCertificado cert={data.certificate} />}
      {data && data.unclassified_count > 0 && (
        <p role="status" className="border border-[var(--cerrado)] rounded-md p-4 mb-6">
          {data.unclassified_count}{" "}
          {data.unclassified_count === 1 ? "lançamento do Caixa está" : "lançamentos do Caixa estão"} em{" "}
          <strong>A classificar</strong> e fora do Resultado do negócio.{" "}
          <Link href="/caixa" className="underline font-semibold">Classificar agora</Link>
        </p>
      )}
      <section aria-labelledby="titulo-periodo" className="mb-8">
        <h2 id="titulo-periodo" className="mb-2">Período</h2>
        <PeriodPicker key={query} periodo={periodo} de={de} ate={ate} onChange={trocar} />
        {data && (
          <p className="text-sm text-muted-foreground mb-4" aria-live="polite">
            {diaBr(data.period.start)} a {diaBr(data.period.end)}, comparado a {diaBr(data.period.previous_start)} a{" "}
            {diaBr(data.period.previous_end)}{loading ? " · atualizando…" : ""}
          </p>
        )}
        {!data && !error ? <PainelCarregando /> : data && <Periodo data={data} />}
      </section>
      {data && (
        <section aria-labelledby="titulo-hoje">
          <h2 id="titulo-hoje" className="mb-3">Situação de hoje</h2>
          <Hoje data={data} />
        </section>
      )}
      {data && !data.today.has_sales && (
        <Card className="mt-8">
          <h2>Comece pelo estoque</h2>
          <p className="text-muted-foreground mb-4">
            Informe as quantidades disponíveis antes de registrar o primeiro pedido.
          </p>
          <div className="flex flex-col sm:flex-row gap-1 sm:gap-5 text-primary font-semibold">
            <Link href="/entradas" className="py-2">Registrar compra ou produção →</Link>
            <Link href="/vendas" className="py-2">Registrar pedido →</Link>
          </div>
        </Card>
      )}
      {data?.certificate && !data.certificate.alert && <AvisoCertificado cert={data.certificate} />}
    </>
  );
}

export default function Dashboard() {
  // useSearchParams pede um limite de Suspense na página
  return (
    <Suspense fallback={<PainelCarregando />}>
      <Conteudo />
    </Suspense>
  );
}
