/* Spec 068: o resumo do que vai mudar. */
import { expect, it } from "vitest";
import { cashChange, cashText, countOf, groupsOf, unknownText } from "@/features/marketplaces/confirm";
import { type Case, type PaymentRow, type Payments, type Recharges } from "@/features/marketplaces/types";

const plain = (s: string) => s.replace(/\u00a0/g, " ");
const pedido = (id: string, extra: Partial<Case> = {}): Case => ({
  id, order_id: `P${id}`, ordered_on: "2026-12-01", status: "completed", status_label: "Concluído", situation: "new",
  actions: ["create"], suggested: "create", hint: null, message: "", lines: [], products: [], gross: "100.00", fees: "20.00",
  seller_discount: "0.00", return_shipping: "0.00", net: "80.00", difference: "0.00", unusual: false, sale: null, ...extra,
});
const pago = (sale: string, extra: Partial<PaymentRow>): PaymentRow => ({
  sale, order_id: `P${sale}`, action: "receive", sold_on: "2026-11-01", net: "100.31", received_on: null, paid_on: "2026-11-20",
  paid: "99.82", difference: "-0.49", message: "", ...extra,
});
const payments = (extra: Partial<Payments> = {}): Payments => ({
  until: "2026-12-16", settled: 0, receive: [], fix: [], reopen: [], problems: [], unknown: [], ...extra,
});
const recharges = (configured: boolean): Recharges => ({
  configured, until: "2026-12-16", count: 1, total: "50.00", found: 0, missing: [{ id: "r1", day: "2026-12-13", amount: "50.00" }], extra: [],
});

it("pedido que precisa de resposta não entra no Confirmar tudo", () => {
  const groups = groupsOf([pedido("1"), pedido("2", { suggested: null, situation: "different" })], null, null);
  expect(groups.map((g) => [g.key, g.lines.length])).toEqual([["create", 1]]);
});

it("pedido novo diz se tem etiqueta, quando alguma foi enviada (072-C4)", () => {
  const detail = (labeled: Set<string> | null) =>
    groupsOf([pedido("1"), pedido("2")], null, null, labeled)[0].lines.map((l) => l.detail.split(" · ")[1] ?? "");
  expect(detail(new Set(["P2"]))).toEqual(["sem etiqueta", "com etiqueta"]);
  expect(detail(null)).toEqual(["", ""]);
});

it("soma o efeito no Caixa e respeita o que foi desmarcado", () => {
  const groups = groupsOf([], payments({
    receive: [pago("a", {})],
    fix: [pago("b", { action: "fix", received_on: "2026-11-13" })],
    reopen: [pago("c", { action: "reopen", net: "59.42", received_on: "2026-12-14", paid: null, paid_on: null, difference: null })],
  }), recharges(true));
  expect(groups.map((g) => g.key)).toEqual(["receive", "fix", "reopen", "recharges"]);
  expect(cashChange(groups, new Set())).toBe(9982 - 49 - 5942 - 5000);
  expect(countOf(groups, new Set(["c", "r1"]))).toBe(2);
  expect(plain(cashText(cashChange(groups, new Set(["c", "r1"]))))).toBe("O saldo do Caixa aumenta R$ 99,33.");
  expect(plain(groups[1].lines[0].detail)).toBe("data de 13/11/2026 para 20/11/2026; valor de R$ 100,31 para R$ 99,82");
});

it("recarga sem categoria escolhida fica de fora", () => {
  expect(groupsOf([], null, recharges(false))).toEqual([]);
});

it("pagamento de fora da loja é informado; o de pedido que ainda vai entrar, não", () => {
  const unknown: Payments["unknown"] = [
    { order_id: "FORA1", paid_on: "2026-10-02", paid: "100.26", reason: "missing" },
    { order_id: "NOVO1", paid_on: "2026-10-02", paid: "10.00", reason: "pending" },
  ];
  expect(plain(unknownText(payments({ unknown })))).toContain("(R$ 100,26): FORA1.");
  expect(unknownText(payments())).toBe("");
});
