/* Recebimentos (spec 067): formato da resposta e textos. As contas vêm prontas da API. */
import { brl } from "@/shared/lib/format";
import { monthLabel } from "@/features/dashboard/lib";

export type ReceivableMonth = { month: string; partial: boolean; received: string; pending: string; came_in: string };
export type Receivables = {
  total: string; received: string; pending: string; received_count: number; pending_count: number;
  stages: { stage: "delivered" | "on_the_way" | "other"; count: number; total: string }[];
  came_in: string; came_in_month: string; months: string[]; monthly: ReceivableMonth[];
};

export const STAGE_LABELS: Record<Receivables["stages"][number]["stage"], string> = {
  delivered: "Entregue, falta pagar",
  on_the_way: "A caminho do cliente",
  other: "A enviar ou outra",
};

/* primeiro e último dia do mês "2026-11", para filtrar a lista */
export function monthRange(month: string): { date_from: string; date_to: string } {
  if (!month) return { date_from: "", date_to: "" };
  const [year, number] = month.split("-").map(Number);
  return { date_from: `${month}-01`, date_to: `${month}-${String(new Date(year, number, 0).getDate()).padStart(2, "0")}` };
}

export const daysSince = (day: string, today: Date) =>
  Math.max(0, Math.round((Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) - Date.parse(`${day}T00:00:00Z`)) / 86_400_000));

const label = (m: ReceivableMonth) => `${monthLabel(m.month)}${m.partial ? "*" : ""}`;
export const monthName = label;

export function ordersSummary(monthly: ReceivableMonth[]): string {
  const open = monthly.filter((m) => Number(m.pending) > 0);
  return open.length
    ? `Falta receber: ${open.map((m) => `${brl(m.pending)} dos pedidos de ${monthLabel(m.month)}`).join("; ")}.`
    : "Nada a receber dos pedidos dos últimos 12 meses.";
}
export function cameInSummary(monthly: ReceivableMonth[]): string {
  const best = monthly.reduce((a, b) => (Number(b.came_in) > Number(a.came_in) ? b : a));
  return Number(best.came_in) ? `O mês em que mais entrou dinheiro foi ${monthLabel(best.month)}: ${brl(best.came_in)}.` : "Nenhum pagamento nos últimos 12 meses.";
}
