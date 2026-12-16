"use client";
import { Suspense } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useApi } from "@/shared/hooks/use-api";
import { brl } from "@/shared/lib/format";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { BarList } from "@/shared/components/charts/bar-list";
import { ChartCard } from "@/shared/components/charts/chart-card";
import { CompositionBar, CompositionTable } from "@/shared/components/charts/composition-bar";
import { DetailList } from "@/shared/components/detail-dialog";
import { Empty, ErrorMessage, Skeleton } from "@/shared/components/feedback";
import { PageHeader } from "@/shared/components/page-header";
import { KpiCard } from "@/features/dashboard/components/kpi-card";
import { PeriodPicker } from "@/features/dashboard/components/period-picker";
import { monthLabel } from "@/features/dashboard/lib";
import { AdsProfitBars } from "@/features/marketplaces/components/ads-profit-bars";
import { MarketplaceOrders } from "@/features/marketplaces/components/marketplace-orders";
import { ProductResults } from "@/features/marketplaces/components/product-results";
import {
  adsSummary, brlOu, coverageWarnings, dia, moneyParts, monthlySummary, percent, plural, productLabel, profitSummary,
} from "@/features/marketplaces/lib";
import { MARKETPLACES, type Credit, type Performance } from "@/features/marketplaces/types";

/* Ads e lucro (spec 063): quanto os marketplaces faturaram, quanto foi para Ads e o que sobrou, por período, mês, produto,
   marketplace e pedido. As contas vêm prontas da API. */
const MonthlyChart = dynamic(() => import("@/features/marketplaces/components/ads-monthly-chart"), {
  ssr: false,
  loading: () => <Skeleton className="h-64 sm:h-72 w-full" />,
});

const TOP = 12;

function Loading() {
  return (
    <div role="status" aria-label="Carregando Ads e lucro…">
      <span className="sr-only">Carregando Ads e lucro…</span>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4 mb-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />)}
      </div>
      <Skeleton className="h-80 w-full" />
    </div>
  );
}

function Table({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <table className="data-table">
      <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} data-label={head[j]}>{c}</td>)}</tr>)}</tbody>
    </table>
  );
}

function CreditCard({ credit }: { credit: Credit }) {
  return (
    <Card>
      <h3 className="text-lg">Crédito de Ads na Shopee</h3>
      <p className="text-sm text-muted-foreground mb-3">
        {credit.until ? `Desde o início da conta até ${dia(credit.until)}, pelo extrato da Shopee.` : "Desde o início da conta, não só no período."}
      </p>
      {!credit.configured && !credit.until ? (
        <p className="text-sm">
          Para ver o crédito, diga qual categoria do Caixa é a das recargas em{" "}
          <Link href="/importacoes" className="underline">Importações</Link>.
        </p>
      ) : (
        <>
          <DetailList items={[
            [credit.until ? "Recargas pagas" : "Recargas lançadas no Caixa", brl(credit.recharged)],
            ["Recargas tiradas dos pedidos", brl(credit.withheld)],
            ["Crédito grátis da Shopee", Number(credit.free) ? brl(credit.free) : ""],
            ["Gasto dos relatórios", `−${brl(credit.spent)}`],
            ["Saldo calculado", <strong key="saldo">{brl(credit.balance)}</strong>],
          ]} />
          <p className="text-sm text-muted-foreground mt-3">
            {credit.until
              ? "O crédito que a Shopee mostra é este mais o que já havia antes da data inicial."
              : Number(credit.balance) < 0
                ? "Saldo negativo: falta lançar alguma recarga no Caixa, ou havia crédito de antes da data inicial."
                : "Para conferir com a Shopee, envie o extrato de Ads em Importações."}
          </p>
        </>
      )}
    </Card>
  );
}

function Results({ data }: { data: Performance }) {
  const t = data.totals;
  const parts = moneyParts(t);
  const gross = Number(t.gross);
  const byAds = [...data.products].sort((a, b) => Number(b.ads) - Number(a.ads) || Number(b.profit_after) - Number(a.profit_after));
  // com muitos produtos: os que mais gastam e, sempre, todos os que deram prejuízo
  const shown = byAds.filter((p, i) => i < TOP || Number(p.profit_after) < 0);
  const warnings = coverageWarnings(data);
  return (
    <>
      {warnings.length > 0 && (
        <div role="status" className="border border-[var(--cerrado)] rounded-md p-4 mb-4 space-y-1 text-sm">
          {warnings.map((w) => <p key={w}>{w}</p>)}
          <p><Link href="/importacoes" className="underline font-semibold">Abrir Importações</Link></p>
        </div>
      )}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4 mb-4">
        <KpiCard title="Faturamento" value={brl(t.gross)}
          variation={`${plural(t.orders, "pedido", "pedidos")}, ${plural(t.units, "unidade", "unidades")}`} />
        <KpiCard title="Gasto com Ads" value={brl(t.ads)} variation={`${percent(t.ads_share)} do faturamento`}
          support={t.orders ? `${brl(Number(t.ads) / t.orders)} por pedido` : undefined} />
        <KpiCard title="Lucro antes dos Ads" value={brl(t.profit_before)} variation="Já sem custo, taxas, frete e embalagens" />
        <KpiCard title="Lucro depois dos Ads" value={brl(t.profit_after)} variation={`${percent(t.margin_after)} do faturamento`}
          support={Number(t.profit_after) < 0 ? "Prejuízo no período" : undefined} />
      </div>
      <div className="grid gap-4">
        <ChartCard title="Para onde foi o faturamento" subtitle="Do período, em reais e em % do faturamento"
          empty={gross > 0 ? null : "Nenhum pedido neste período"}
          summary={parts.map((p) => `${p.label}: ${brl(p.value)}`).join("; ")}
          table={<CompositionTable parts={parts} total={gross} totalLabel="Faturamento" />}>
          <CompositionBar parts={parts} total={gross} totalLabel="Faturamento" />
        </ChartCard>
        <ChartCard title="Ads e lucro por mês" subtitle="Desde o início da conta, em reais · * mês em andamento"
          empty={data.monthly.length ? null : "Envie uma planilha de pedidos para começar"}
          summary={monthlySummary(data.monthly)}
          table={<Table head={["Mês", "Faturamento", "Lucro antes dos Ads", "Gasto com Ads", "Lucro depois dos Ads"]}
            rows={data.monthly.map((m) => [
              `${monthLabel(m.month)}${m.partial ? " (em andamento)" : ""}${m.estimated ? " (Ads estimado)" : ""}`,
              brl(m.gross), brl(m.profit_before), brl(m.ads), brl(m.profit_after)])} />}>
          <MonthlyChart monthly={data.monthly} />
        </ChartCard>
        <ChartCard title="Ads e lucro por produto" subtitle="Do período, de quem gasta mais em Ads para quem gasta menos"
          empty={shown.length ? null : "Nenhum pedido nem gasto com Ads neste período"}
          summary={`${adsSummary(data.products, t.ads)} ${profitSummary(data.products)}`}
          footnote={byAds.length > shown.length ? "Os que mais gastam e todos os prejuízos. O resto está em “Resultado por produto”." : undefined}
          table={<Table head={["Produto", "Vendidos", "Lucro antes dos Ads", "Gasto com Ads", "Ads por unidade", "Lucro depois dos Ads"]}
            rows={byAds.map((p) => [
              productLabel(p), p.units, brl(p.profit_before), brl(p.ads), brlOu(p.ads_per_unit), brl(p.profit_after)])} />}>
          <AdsProfitBars rows={shown.map((p) => ({
            key: `${p.name}-${p.products.join()}`, label: productLabel(p), before: Number(p.profit_before), ads: Number(p.ads),
            after: Number(p.profit_after),
            support: !p.units ? "nenhum vendido" : Number(p.ads)
              ? `${plural(p.units, "vendido", "vendidos")}, ${brlOu(p.ads_per_unit)} de Ads em cada` : plural(p.units, "vendido", "vendidos"),
          }))} />
        </ChartCard>
        <div className="grid lg:grid-cols-2 gap-4 items-start">
          <ChartCard title="Ads por marketplace" subtitle="Gasto do período, em reais"
            empty={Number(t.ads) > 0 ? null : "Nenhum gasto com Ads neste período"}
            summary={data.channels.map((c) => `${c.label}: ${brl(c.ads)}`).join("; ")}
            footnote="Hoje só a Shopee tem relatório de Ads importado."
            table={<Table head={["Marketplace", "Faturamento", "Gasto com Ads", "Lucro depois dos Ads"]}
              rows={data.channels.map((c) => [c.label, brl(c.gross), brl(c.ads), brl(c.profit_after)])} />}>
            <BarList rows={data.channels.filter((c) => c.orders || Number(c.ads)).map((c) => ({
              key: c.channel, label: c.label, value: c.ads,
              support: `${percent(c.ads_share)} do faturamento de ${brl(c.gross)} · lucro depois dos Ads ${brl(c.profit_after)}`,
            }))} />
          </ChartCard>
          {data.credit && <CreditCard credit={data.credit} />}
        </div>
      </div>
    </>
  );
}

function Content() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const periodo = params.get("periodo") || (params.get("de") ? "personalizado" : "mes");
  const de = params.get("de") || "";
  const ate = params.get("ate") || "";
  const channel = params.get("canal") || "";
  const query = new URLSearchParams({
    periodo, ...(periodo === "personalizado" ? { de, ate } : {}), ...(channel ? { channel } : {}),
  }).toString();
  const { data, error, loading } = useApi<Performance>(`marketplace/performance?${query}`);
  // período e marketplace ficam no endereço: dá para voltar, recarregar e guardar
  const go = (next: { periodo: string; de?: string; ate?: string }, canal = channel) => {
    const q = new URLSearchParams({
      ...(next.periodo === "personalizado" ? { de: next.de || "", ate: next.ate || "" }
        : next.periodo === "mes" ? {} : { periodo: next.periodo }),
      ...(canal ? { canal } : {}),
    }).toString();
    router.replace(`${pathname}${q ? `?${q}` : ""}`, { scroll: false });
  };
  return (
    <>
      <PageHeader title="Ads e lucro"
        description="Quanto os marketplaces faturaram, quanto foi para Ads e o que sobrou."
        actions={<Button asChild><Link href="/importacoes">Importar arquivos</Link></Button>}
        howItWorks={<>
          <p><strong>Lucro antes dos Ads</strong> é o preço cheio menos descontos, taxas, frete, custo dos produtos e embalagens.</p>
          <p><strong>Gasto com Ads</strong> vem dos relatórios da Shopee: o anúncio próprio do produto mais a parte dele na campanha
            da loja. Recarga não é gasto, é crédito.</p>
          <p><strong>Lucro depois dos Ads</strong> é a diferença entre os dois.</p>
        </>} />
      <div className="flex flex-wrap items-start gap-3">
        <PeriodPicker key={`${periodo}-${de}-${ate}`} periodo={periodo} de={de} ate={ate} onChange={go} />
        <div className="mb-4">
          <label htmlFor="canal">Marketplace</label>
          <select id="canal" value={channel} onChange={(e) => go({ periodo, de, ate }, e.target.value)}>
            <option value="">Todos</option>
            {MARKETPLACES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
      </div>
      <ErrorMessage message={error} />
      {data && (
        <p className="text-sm text-muted-foreground mb-4" aria-live="polite">
          {dia(data.start)} a {dia(data.end)}
          {data.counting_from ? ` · a conta de Ads começa em ${dia(data.counting_from)}` : ""}
          {data.coverage.last_day ? ` · relatórios até ${dia(data.coverage.last_day)}` : ""}
          {loading ? " · atualizando…" : ""}
        </p>
      )}
      {!data ? !error && <Loading /> : !data.counting_from && !data.totals.orders ? (
        <Card>
          <Empty action={<Button asChild><Link href="/importacoes">Importar arquivos da Shopee</Link></Button>}>
            Nenhum pedido de marketplace neste período.
          </Empty>
        </Card>
      ) : (
        <>
          <Results data={data} />
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 mt-4">
            <ProductResults products={data.products} />
            <MarketplaceOrders key={`${data.start}-${data.end}-${channel}`} start={data.start} end={data.end} channel={channel} />
          </div>
        </>
      )}
    </>
  );
}

export default function AdsPage() {
  // useSearchParams pede um limite de Suspense na página
  return <Suspense fallback={<Loading />}><Content /></Suspense>;
}
