/* Spec 049-C1: taxas de marketplace com os exemplos de docs/calculadora-marketplace.md. */
import { describe, expect, it } from "vitest";
import { calcularMarket, faixaShopee, porcento } from "@/features/tools/lib/marketplace";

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
