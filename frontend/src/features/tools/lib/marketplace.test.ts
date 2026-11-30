/* Spec 049-C1: taxas de marketplace com os exemplos de docs/calculadora-marketplace.md. */
import { describe, expect, it } from "vitest";
import { calcularMarket, composicaoPreco, faixaShopee, porcento } from "@/features/tools/lib/marketplace";

const base = { custo: 0, recarga: 0, taxaCpf: 0, plano: "classico" as const };

describe("Shopee", () => {
  it("pedido real de R$ 79,99 com recarga de 3%: taxas 20,50 e depósito 57,09", () => {
    const r = calcularMarket({ ...base, market: "shopee", preco: 79.99, recarga: 3 });
    expect(r.taxas).toBeCloseTo(20.5, 2);
    expect(r.deposito).toBeCloseTo(57.09, 2);
  });

  it("R$ 229,99 pela tabela de hoje: taxas 58,20", () => {
    const r = calcularMarket({ ...base, market: "shopee", preco: 229.99, recarga: 5 });
    expect(r.taxas).toBeCloseTo(58.2, 2);
  });

  it("abaixo de R$ 9 a taxa fixa é metade do preço; faixas de cima", () => {
    expect(faixaShopee(8)).toMatchObject({ comissao: 0.2, taxaFixa: 4 });
    expect(faixaShopee(80)).toMatchObject({ comissao: 0.14, taxaFixa: 16 });
    expect(faixaShopee(600)).toMatchObject({ comissao: 0.14, taxaFixa: 26 });
  });

  it("vendedor CPF soma R$ 3,00 por item e o lucro desconta o custo", () => {
    const r = calcularMarket({ ...base, market: "shopee", preco: 50, custo: 20, taxaCpf: 3 });
    expect(r.taxas).toBeCloseTo(50 * 0.2 + 4.5 + 3, 6);
    expect(r.lucro).toBeCloseTo(50 - 20 - 17.5, 6);
  });
});

describe("Mercado Livre", () => {
  it("clássico abaixo de R$ 79: 13% + R$ 6,50; premium acima: 17,5% sem extra", () => {
    expect(calcularMarket({ ...base, market: "meli", preco: 60 }).taxas).toBeCloseTo(14.3, 6);
    expect(calcularMarket({ ...base, market: "meli", preco: 100, plano: "premium" }).taxas).toBeCloseTo(17.5, 6);
  });

  it("recarga de Ads só vale na Shopee", () => {
    expect(calcularMarket({ ...base, market: "meli", preco: 100, recarga: 5 }).recarga).toBe(0);
  });
});

it("sem preço a conta fica vazia; porcentagem com vírgula", () => {
  expect(calcularMarket({ ...base, market: "shopee", preco: 0 }).vazio).toBe(true);
  expect(porcento(12.345)).toBe("12,3%");
});

/* Spec 053-C1: "Para onde vai o preço" — as partes da barra somam o preço de venda. */
describe("053-C1 composicaoPreco", () => {
  const base = { custo: 10, recarga: 0, taxaCpf: 0, plano: "classico" as const };
  const soma = (parts: ReturnType<typeof composicaoPreco>) =>
    parts.reduce((t, p) => t + (p.kind === "loss" ? -p.value : p.value), 0);

  it("Shopee com lucro: custo + comissão + taxa fixa + Ads + lucro = preço", () => {
    const e = { ...base, market: "shopee" as const, preco: 50, recarga: 3 };
    const parts = composicaoPreco(e, calcularMarket(e));
    expect(parts.map((p) => p.label)).toEqual(["Custo do produto", "Comissão", "Taxa fixa", "Ads (recarga)", "Lucro"]);
    expect(soma(parts)).toBeCloseTo(50, 10);
    expect(parts.find((p) => p.label === "Comissão")!.value).toBeCloseTo(10, 10); // 20% de 50
    expect(parts.find((p) => p.label === "Taxa fixa")!.value).toBeCloseTo(4.5, 10);
    expect(parts.find((p) => p.label === "Ads (recarga)")!.value).toBeCloseTo(1.5, 10);
  });

  it("Mercado Livre com prejuízo: o prejuízo fica além do preço e a conta continua batendo", () => {
    const e = { ...base, market: "meli" as const, preco: 20, custo: 18 };
    const r = calcularMarket(e);
    const parts = composicaoPreco(e, r);
    const perda = parts.find((p) => p.kind === "loss")!;
    expect(perda.label).toBe("Prejuízo");
    expect(perda.value).toBeCloseTo(-r.lucro, 10);
    expect(soma(parts)).toBeCloseTo(20, 10);
    // as partes de custo e taxa juntas passam do preço exatamente pelo prejuízo
    expect(parts.filter((p) => p.kind !== "loss").reduce((t, p) => t + p.value, 0)).toBeCloseTo(20 + perda.value, 10);
  });

  it("preço vazio não tem partes", () => {
    const e = { ...base, market: "shopee" as const, preco: 0 };
    expect(composicaoPreco(e, calcularMarket(e))).toEqual([]);
  });
});
