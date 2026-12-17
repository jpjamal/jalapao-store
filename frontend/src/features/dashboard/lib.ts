/* Textos do painel (spec 045): só apresentação. As contas (variação, margem, ticket) vêm prontas da API. */
import { brl } from "@/shared/lib/format";
import { type Dashboard } from "@/features/dashboard/types";

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/* "2026-11" → "nov/26" */
export function monthLabel(month: string): string {
  const [ano, mes] = month.split("-");
  return `${MESES[Number(mes) - 1]}/${ano.slice(2)}`;
}

/* valor curto para eixo: "R$ 1,2 mil", "R$ 3,4 mi" */
const compacto = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  notation: "compact",
  maximumFractionDigits: 1,
});
export const brlCurto = (v: string | number) => compacto.format(Number(v));

const umaCasa = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

/* Variação sobre o período anterior, em texto e com seta: nunca só pela cor.
   `pp` para margem (pontos percentuais). Sem base: "sem pedidos no período anterior". */
export function variationText(change: string | null, kind: "pct" | "pp" = "pct", semBase?: string): string {
  if (change == null) return semBase ?? "sem pedidos no período anterior";
  const v = Number(change);
  const seta = v > 0 ? "↑" : v < 0 ? "↓" : "=";
  const valor = v === 0 ? "igual ao" : `${seta} ${umaCasa(Math.abs(v))}${kind === "pp" ? " p.p." : "%"} sobre o`;
  return v === 0 ? "igual ao período anterior" : `${valor} período anterior`;
}

export const percent = (v: string | null) => (v == null ? "—" : `${umaCasa(Number(v))}%`);

/* "01/11/2026" a partir de "2026-11-01" */
export const diaBr = (iso: string) => iso.split("-").reverse().join("/");

/* textos alternativos dos gráficos: a conclusão principal, gerada dos dados (spec 045-C6) */
export function monthlySummary(monthly: Dashboard["monthly"]): string {
  const comVenda = monthly.filter((m) => Number(m.gross) > 0);
  if (!comVenda.length) return "Nenhum pedido nos últimos 12 meses.";
  const melhor = comVenda.reduce((a, b) => (Number(b.gross) > Number(a.gross) ? b : a));
  const negativos = monthly.filter((m) => Number(m.profit) < 0).length;
  return (
    `Faturamento e lucro dos últimos 12 meses. Maior faturamento em ${monthLabel(melhor.month)}: ${brl(melhor.gross)}.` +
    (negativos ? ` ${negativos} ${negativos === 1 ? "mês teve" : "meses tiveram"} lucro negativo.` : "")
  );
}

export function channelSummary(channels: Dashboard["channels"]): string {
  const total = channels.reduce((t, c) => t + Number(c.gross), 0);
  if (!channels.length || !total) return "Nenhum pedido neste período.";
  const top = channels[0];
  return `${top.label} teve ${umaCasa((Number(top.gross) / total) * 100)}% do faturamento do período (${brl(top.gross)}).`;
}

export function productsSummary(products: Dashboard["top_products"]): string {
  if (!products.length) return "Nenhum pedido neste período.";
  const top = products[0];
  return `${top.name} foi o produto de maior faturamento no período: ${brl(top.gross)} em ${top.quantity} ${top.quantity === 1 ? "unidade" : "unidades"}.`;
}

/* Do lucro real ao Resultado do negócio (063-C24). Linha zerada não aparece. */
export function resultAccount(t: Pick<Dashboard["today"], "realized_profit" | "business_result" | "result_parts">): [string, string][] {
  const signed = (v: number) => `${v < 0 ? "−" : "+"}${brl(Math.abs(v))}`;
  const rows: [string, number][] = [
    ["Gasto com Ads", -Number(t.result_parts.ads)],
    ["Crédito grátis da Shopee usado nos Ads", Number(t.result_parts.ads_free ?? 0)],
    ["Insumos que contam como despesa", -Number(t.result_parts.supplies)],
    ["Outros lançamentos do Caixa que contam", Number(t.result_parts.manual)],
  ];
  return [
    ["Lucro real", brl(t.realized_profit)],
    ...rows.filter(([, v]) => v).map(([label, v]): [string, string] => [label, signed(v)]),
    ["Resultado do negócio", brl(t.business_result)],
  ];
}
