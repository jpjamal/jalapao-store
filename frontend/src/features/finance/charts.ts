/* Gráficos do Caixa (spec 053): tipos da API e os textos (conclusão e saldo com sinal). As contas vêm da API. */
import { brl } from "@/shared/lib/format";
import { monthLabel } from "@/features/dashboard/lib";

export type CashMonth = { month: string; in_total: string; out_total: string; balance: string; partial: boolean };
export type CashOutflow = { category: string; category_name: string; total: string; is_unclassified: boolean };
export type CashCharts = { monthly: CashMonth[]; outflow_by_category: CashOutflow[] };

/* "+R$ 70,00" / "−R$ 15,50": o sinal escrito, não só a cor. `curto` para caber em cima da coluna. */
export function saldoTexto(balance: string, curto = false): string {
  const v = Number(balance);
  const valor = curto
    ? new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", notation: "compact", maximumFractionDigits: 1 }).format(Math.abs(v))
    : brl(Math.abs(v));
  return v > 0 ? `+${valor}` : v < 0 ? `−${valor}` : valor;
}

export function monthlyCashSummary(monthly: CashMonth[]): string {
  const entradas = monthly.reduce((t, m) => t + Number(m.in_total), 0);
  const saidas = monthly.reduce((t, m) => t + Number(m.out_total), 0);
  const ultimo = monthly.at(-1);
  if (!entradas && !saidas) return "Nenhum lançamento nos últimos 12 meses.";
  const mes = ultimo ? `${monthLabel(ultimo.month)}${ultimo.partial ? " (até hoje)" : ""}` : "";
  return `Nos últimos 12 meses entraram ${brl(entradas)} e saíram ${brl(saidas)}, saldo de ${saldoTexto(String(entradas - saidas))}. Em ${mes}, saldo de ${saldoTexto(ultimo?.balance ?? "0")}.`;
}

export function outflowSummary(rows: CashOutflow[]): string {
  if (!rows.length) return "Nenhuma saída no período.";
  const total = rows.reduce((t, r) => t + Number(r.total), 0);
  const maior = rows.find((r) => !r.is_unclassified) ?? rows[0];
  const parte = total > 0 ? Math.round((Number(maior.total) / total) * 100) : 0;
  const semClasse = rows.find((r) => r.is_unclassified);
  return `Saíram ${brl(total)} no período; a maior saída é ${maior.category_name}, com ${brl(maior.total)} (${parte}%).` +
    (semClasse ? ` ${brl(semClasse.total)} ainda estão em "A classificar".` : "");
}
