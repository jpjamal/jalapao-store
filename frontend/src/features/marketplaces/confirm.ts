/* "O que vai mudar" (spec 068): o que não tem dúvida, em grupos que se marcam ou desmarcam. As contas e a decisão de cada
   linha vêm do servidor; aqui só se monta o resumo. */
import { brl } from "@/shared/lib/format";
import { dia, plural } from "@/features/marketplaces/lib";
import { type Case, type PaymentRow, type Payments, type Recharges } from "@/features/marketplaces/types";

export type Line = { id: string; title: string; detail: string; cents: number };
export type Group = { key: string; title: string; help: string; lines: Line[] };

const cents = (v: string | null) => Math.round(Number(v ?? 0) * 100);

/* sem dúvida: o servidor já sugeriu a ação. O resto espera resposta */
export const isAutomatic = (c: Case) => !!c.suggested && c.actions.includes(c.suggested);

const paidLine = (r: PaymentRow): Line => {
  const gap = Number(r.difference);
  const value = gap ? `, ${brl(Math.abs(gap))} ${gap < 0 ? "a menos" : "a mais"} que o previsto` : "";
  if (r.action === "receive")
    return { id: r.sale, title: r.order_id, detail: `${brl(r.paid ?? 0)} em ${dia(r.paid_on ?? "")}${value}`, cents: cents(r.paid) };
  if (r.action === "reopen")
    return { id: r.sale, title: r.order_id, detail: `${brl(r.net)}, marcado em ${dia(r.received_on ?? "")}`, cents: -cents(r.net) };
  const day = r.received_on === r.paid_on ? "" : `data de ${dia(r.received_on ?? "")} para ${dia(r.paid_on ?? "")}`;
  const amount = gap ? `valor de ${brl(r.net)} para ${brl(r.paid ?? 0)}` : "";
  return {
    id: r.sale, title: r.order_id, cents: cents(r.difference),
    detail: [day, amount].filter(Boolean).join("; ") || "tira a recarga de Ads que não existiu",
  };
};

/* `labeled`: pedidos novos com etiqueta esperando (spec 072); nulo quando nenhuma etiqueta foi enviada. */
export function groupsOf(
  orders: Case[], payments: Payments | null, recharges: Recharges | null, labeled: Set<string> | null = null,
): Group[] {
  const automatic = orders.filter(isAutomatic);
  const orderLine = (c: Case): Line => ({
    id: c.id, title: c.order_id, cents: c.suggested === "cancel" && c.sale?.received ? -cents(c.sale.net) : 0,
    detail: `${dia(c.ordered_on)}, ${c.products.map((p) => `${p.units}× ${p.name}`).join(", ") || c.status_label}, líquido ${brl(c.net)}`,
  });
  const by = (test: (c: Case) => boolean) => automatic.filter(test).map(orderLine);
  const labelText = (c: Case) => (labeled ? (labeled.has(c.order_id) ? " · com etiqueta" : " · sem etiqueta") : "");
  const created = automatic.filter((c) => c.suggested === "create").map((c) => {
    const line = orderLine(c);
    return { ...line, detail: line.detail + labelText(c) };
  });
  const groups: Group[] = [
    { key: "create", title: "Pedidos novos", help: "Entram a receber. O estoque e a embalagem baixam.", lines: created },
    { key: "cancel", title: "Pedidos cancelados na Shopee", help: "São cancelados aqui também, e o estoque volta.", lines: by((c) => c.suggested === "cancel") },
    { key: "complete", title: "Pedidos para completar", help: "Ganham o preço cheio e as taxas. Líquido, estoque e Caixa não mudam.",
      lines: by((c) => c.suggested !== "create" && c.suggested !== "cancel") },
    { key: "receive", title: "Pagos pela Shopee", help: "Passam a recebidos, com a data e o valor do pagamento.", lines: (payments?.receive ?? []).map(paidLine) },
    { key: "fix", title: "Já recebidos, para acertar", help: "A data ou o valor não é o que a Shopee pagou.", lines: (payments?.fix ?? []).map(paidLine) },
    { key: "reopen", title: "Voltam para A receber", help: "Estão marcados como recebidos, mas a Shopee ainda não pagou.", lines: (payments?.reopen ?? []).map(paidLine) },
    { key: "recharges", title: "Recargas de Ads que faltam no Caixa", help: "Saem do Caixa na data de cada uma.",
      lines: (recharges?.configured ? recharges.missing : []).map((r) => ({ id: r.id, title: dia(r.day), detail: brl(r.amount), cents: -cents(r.amount) })) },
  ];
  return groups.filter((g) => g.lines.length);
}

/* quanto o saldo do Caixa muda com o que está marcado, em centavos */
export const cashChange = (groups: Group[], skipped: Set<string>) =>
  groups.flatMap((g) => g.lines).reduce((total, l) => total + (skipped.has(l.id) ? 0 : l.cents), 0);

export const countOf = (groups: Group[], skipped: Set<string>) =>
  groups.flatMap((g) => g.lines).filter((l) => !skipped.has(l.id)).length;

export function cashText(value: number): string {
  if (!value) return "O saldo do Caixa não muda.";
  return `O saldo do Caixa ${value > 0 ? "aumenta" : "diminui"} ${brl(Math.abs(value) / 100)}.`;
}

/* pagamentos de pedidos que não estão na loja, para informar */
export function unknownText(payments: Payments | null): string {
  const rows = (payments?.unknown ?? []).filter((r) => r.reason !== "pending");
  if (!rows.length) return "";
  const total = rows.reduce((t, r) => t + cents(r.paid), 0) / 100;
  return `${plural(rows.length, "pagamento é de pedido que não está", "pagamentos são de pedidos que não estão")} na sua loja (${brl(total)}): ${
    rows.map((r) => `${r.order_id}${r.reason === "cancelled" ? ", cancelado aqui" : ""}`).join("; ")}. Não entram no Caixa.`;
}
