/* Spec 063: textos e escolhas das telas Importações e Ads e lucro. As contas são testadas no backend. */
import { expect, it } from "vitest";
import {
  adsSummary, batchLines, choiceOf, chunks, coverageWarnings, effects, moneyParts, productLabel, profitSummary, skuNote, skuToFix,
  sumAmounts, toApply,
} from "@/features/marketplaces/lib";
import {
  type Action, type Case, type ImportBatch, type Performance, type ProductLink, type ProductResult,
  type Totals,
} from "@/features/marketplaces/types";

const semEspaco = (s: string) => s.replace(/\u00a0/g, " ");

function pedido(id: string, extra: Partial<Case> = {}): Case {
  return {
    id, order_id: `P${id}`, ordered_on: "2026-12-01", status: "completed", status_label: "Concluído", situation: "new",
    actions: ["create"], suggested: "create", hint: null, message: "", lines: [], products: [], gross: "100.00",
    fees: "20.00", seller_discount: "0.00", return_shipping: "0.00", net: "80.00", difference: "0.00", unusual: false,
    sale: null, ...extra,
  };
}
const venda = { id: "v1", reference: "", sold_on: "2026-12-01", net: "77.00", ads_withheld: "0.00", received: true };
const diferente = (id: string, extra: Partial<Case> = {}) => pedido(id, {
  situation: "different", actions: ["ads", "sheet", "keep"], suggested: null, hint: "ads", difference: "3.00", sale: venda,
  ...extra,
});

it("063-C6: valor diferente só entra na aplicação depois da escolha do dono", () => {
  const casos = [pedido("1"), diferente("2")];
  expect(choiceOf({}, casos[1])).toBe("");
  expect(toApply(casos, {})).toEqual([{ id: "1", action: "create" }]);
  expect(toApply(casos, { 2: "ads" })).toEqual([{ id: "1", action: "create" }, { id: "2", action: "ads" }]);
});

it("desmarcar o que veio sugerido tira o pedido da aplicação", () => {
  expect(toApply([pedido("1")], { 1: "" })).toEqual([]);
});

it("063-C7: ligar a uma venda parecida manda qual venda é", () => {
  const caso = pedido("1", { situation: "similar", actions: ["link", "create"], suggested: null, sale: venda });
  expect(toApply([caso], {})).toEqual([]);
  expect(toApply([caso], { 1: "link" })).toEqual([{ id: "1", action: "link", sale_id: "v1" }]);
  // criar também: o servidor confere que a pergunta foi sobre esta venda
  expect(toApply([caso], { 1: "create" })).toEqual([{ id: "1", action: "create", sale_id: "v1" }]);
});

it("cancelamentos vão primeiro, para o estoque voltar antes das vendas novas", () => {
  const casos = [pedido("1"), pedido("2", { situation: "cancelled", actions: ["cancel"], suggested: "cancel", sale: venda }), pedido("3")];
  expect(toApply(casos, {}).map((c) => c.id)).toEqual(["2", "1", "3"]);
});

it("escolha que o servidor não oferece mais é ignorada", () => {
  expect(toApply([pedido("1")], { 1: "sheet" })).toEqual([]);
});

it("divide em partes sem perder nem repetir pedido", () => {
  const itens = Array.from({ length: 45 }, (_, i) => i);
  expect(chunks(itens, 20).map((p) => p.length)).toEqual([20, 20, 5]);
  expect(chunks(itens, 20).flat()).toEqual(itens);
  expect(chunks([], 20)).toEqual([]);
});

it("a confirmação diz o que muda no estoque e no caixa", () => {
  const casos = [pedido("1"), diferente("2"), diferente("3"), diferente("4", { sale: { ...venda, received: false } })];
  const escolhas: Record<string, Action> = { 2: "ads", 3: "sheet", 4: "sheet" };
  const textos = effects(casos, escolhas).map(semEspaco);
  expect(textos).toEqual([
    "1 pedido novo, a receber. O estoque e a embalagem baixam.",
    "1 pedido completado com preço cheio e taxas. Líquido, estoque e caixa não mudam.",
    // só a venda já recebida mexe no Caixa
    "2 pedidos passam a ter o líquido da planilha. No Caixa entram R$ 3,00, dos que já foram recebidos.",
  ]);
});

const lote = { id: "b", channel: "shopee", kind_label: "x", file_name: "x", actor_name: "x", created_at: "2026-12-16T10:00:00Z" };

it("063-C11: diz quantos pedidos ficaram de fora por serem anteriores à data inicial", () => {
  const batch: ImportBatch = { ...lote, kind: "orders", summary: {
    result: "imported", period: ["2026-09-01", "2026-09-30"], start: "2026-10-01", orders: 17, new: 2, updated: 0, unchanged: 0,
    before_start: 15, older: 0, learned: 1, problems: [],
  } };
  expect(batchLines(batch)).toEqual([
    "01/09/2026 a 30/09/2026: 2 pedidos novos.",
    "15 pedidos de antes de 01/10/2026 ficaram de fora.",
    "1 produto reconhecido pelos pedidos já cadastrados.",
  ]);
  expect(batchLines({ ...batch, summary: { ...batch.summary, learned: 0, by_sku: 2 } } as ImportBatch).at(-1))
    .toBe("2 produtos reconhecidos pelo SKU do anúncio.");
});

it("064-C6: lista o que acertar na Shopee, do mais grave para o menos", () => {
  const link = (sku_status: ProductLink["sku_status"], channel_sku = ""): ProductLink => ({
    listing_id: sku_status, title: sku_status, item_id: "", variation: "", orders: 0, units: 1, product_id: "p", product_name: "P",
    suggestion_id: null, suggested_by: "", shop_sku: "SKU-P-0001", channel_sku, sku_status,
  });
  const links = [link("missing"), link("ok", "SKU-P-0001"), link("no_orders"), link("other_product", "SKU-Q-0002"), link("different", "ABC"), link("")];
  expect(skuToFix(links).map(skuNote)).toEqual([
    "Na Shopee está “SKU-Q-0002”, que é de outro produto da loja.",
    "Na Shopee está “ABC”.",
    "Sem SKU na Shopee no último pedido.",
    "Ainda sem pedido para conferir o SKU.",
  ]);
});

it("relatório de Ads: gasto, substituição e dia que não tinha terminado", () => {
  const summary = {
    result: "imported" as const, period: ["2026-12-01", "2026-12-16"] as [string, string], start: "2026-10-01", spend: "114.91",
    listings: 1, replaced: [["2026-12-01", "2026-12-09"]], open_day: "2026-12-16",
  };
  expect(batchLines({ ...lote, kind: "general", summary }).map(semEspaco)).toEqual([
    "01/12/2026 a 16/12/2026: R$ 114,91 de gasto em 1 anúncio.",
    "Substituiu o relatório anterior do mesmo período.",
    "O dia 16/12/2026 ainda não tinha terminado quando o arquivo foi gerado. Exporte de novo amanhã para fechar esse dia.",
  ]);
  expect(batchLines({ ...lote, kind: "general", summary: { ...summary, result: "repeated" } })[0]).toContain("Nada mudou");
  expect(batchLines({ ...lote, kind: "detailed", summary: { ...summary, result: "before_start" } })[0]).toContain("não entra na conta");
});

it("063-C19: o extrato diz o que trouxe, o que ficou de fora e quando não há novidade", () => {
  const extrato: ImportBatch = {
    id: "1", channel: "shopee", kind: "statement", kind_label: "Ads: extrato", file_name: "x.csv", actor_name: "", created_at: "",
    summary: {
      result: "imported", period: ["2026-09-01", "2026-11-29"], start: "2026-10-01", recharged: "915.00", automatic: "13.05",
      free: "26.00", spend: "909.65", new: 3, before_start: 2, problems: ["Linha estranha"],
    },
  };
  expect(batchLines(extrato).map(semEspaco)).toEqual([
    "01/09/2026 a 29/11/2026: R$ 915,00 de recargas pagas, R$ 13,05 de recarga automática, R$ 26,00 de crédito grátis e R$ 909,65 de gasto.",
    "O que é de antes de 01/10/2026 ficou de fora.", "Linha estranha",
  ]);
  expect(batchLines({ ...extrato, summary: { ...extrato.summary, new: 0 } })).toContain("Nenhum crédito novo: tudo já tinha sido enviado.");
});

it("soma das recargas sem erro de centavo", () => {
  expect(sumAmounts([{ amount: "0.10" }, { amount: "0.20" }, { amount: "50.00" }])).toBe(50.3);
});

const totais: Totals = {
  orders: 2, units: 3, gross: "200.00", discount: "0.00", fees: "50.00", shipping: "0.00", cost: "80.00", supplies: "5.00",
  withheld: "0.00", profit_before: "65.00", ads: "25.00", profit_after: "40.00", ads_share: "12.5", margin_after: "20.0",
};

it("063-C15: as partes somam o faturamento, e parte zerada não aparece", () => {
  const partes = moneyParts(totais);
  expect(partes.reduce((t, p) => t + p.value, 0)).toBe(200);
  expect(partes.map((p) => p.label)).toEqual([
    "Custo dos produtos", "Taxas do marketplace", "Ads", "Embalagens e insumos", "Lucro depois dos Ads",
  ]);
});

it("prejuízo aparece com nome, não como lucro negativo", () => {
  expect(moneyParts({ ...totais, ads: "75.00", profit_after: "-10.00" }).at(-1)).toEqual({
    label: "Prejuízo", value: 10, kind: "loss",
  });
});

function produto(name: string, ads: string, after: string, products = [name]): ProductResult {
  return {
    name, products, linked: true, units: 1, orders: 1, gross: "100.00", profit_before: "30.00", ads, profit_after: after,
    margin_after: "0.0", ads_per_unit: ads, ads_share: "0.0", clicks: 0, impressions: 0, ads_items: 0, ads_gmv: "0.00", roas: null,
  };
}

it("textos alternativos dizem o maior gasto, o maior lucro e os prejuízos", () => {
  const lista = [produto("Controle", "75.00", "10.00", ["Controle", "Controle preto"]), produto("Fone", "25.00", "-5.00")];
  expect(productLabel(lista[0])).toBe("Controle e mais 1");
  expect(semEspaco(adsSummary(lista, "100.00"))).toBe("Controle e mais 1 teve o maior gasto com Ads: R$ 75,00 (75% do total).");
  expect(semEspaco(profitSummary(lista))).toBe(
    "Controle e mais 1 deu o maior lucro depois dos Ads: R$ 10,00. 1 anúncio ficou no prejuízo.");
  expect(adsSummary([], "0")).toBe("Nenhum gasto com Ads neste período.");
});

it("063-C13: avisa lacuna, dia aberto, estimativa e gasto sem anúncio; centavo de arredondamento não vira aviso", () => {
  const base = {
    start: "2026-12-01", end: "2026-12-16", counting_from: "2026-10-01", totals: totais, unallocated: "-0.01", estimated: false,
    monthly: [], channels: [], products: [], coverage: { gaps: [], last_day: null, open_days: [] },
    credit: { configured: true, until: null, recharged: "0", withheld: "0", free: "0", spent: "0", balance: "0" },
  } satisfies Performance;
  expect(coverageWarnings(base)).toEqual([]);
  const avisos = coverageWarnings({
    ...base, unallocated: "12.00", estimated: true,
    coverage: { gaps: [["2026-12-10", "2026-12-12"], ["2026-12-15", "2026-12-15"]], last_day: null, open_days: ["2026-12-16"] },
    credit: { ...base.credit, configured: false },
  });
  expect(avisos).toHaveLength(5);
  expect(avisos[0]).toContain("10/12/2026 a 12/12/2026, 15/12/2026");
});

it("último envio por bloco (spec 071)", async () => {
  const { lastSent } = await import("@/features/marketplaces/lib");
  const data = { orders: null, balance: null, general: "2026-12-10T12:00:00Z", detailed: "2026-12-15T12:30:00Z", statement: null };
  expect(lastSent(undefined, ["orders"])).toBe("");
  expect(lastSent(data, ["orders"])).toBe("Nenhum envio ainda");
  expect(lastSent(data, ["general", "detailed"])).toMatch(/^Último envio: 15\/12 às \d\d:30$/);
});
