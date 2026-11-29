/* Spec 049-C1: ROAS com os casos conferidos na validação da spec 038. */
import { expect, it } from "vitest";
import { calcularRoas, taxasDoCanal } from "@/features/tools/lib/roas";

const vazio = {
  custo: 0, custosOperacao: 0, preco: 0, taxaPct: 0, taxaFixa: 0, impostosPct: 0, frete: 0, rentabilidadePct: 10,
  gastoAtual: 0,
};

it("compra 20, operação 3, venda 80, taxa 14% + 16, imposto 4%, frete 5, gasto 6", () => {
  const r = calcularRoas({
    ...vazio, custo: 20, custosOperacao: 3, preco: 80, taxaPct: 14, taxaFixa: 16, impostosPct: 4, frete: 5, gastoAtual: 6,
  });
  expect(r.lucro).toBeCloseTo(21.6, 2);
  expect(r.empate).toBeCloseTo(3.7, 2);
  expect(r.visibilidade).toBeCloseTo(7.41, 2);
  expect(r.rentabilidade).toBeCloseTo(37.04, 2);
  expect(r.roasAtual).toBeCloseTo(13.33, 2);
  expect(r.classificacao).toBe("visibilidade");
});

it("compra 10, operação 2, venda 60, taxa 20% + 4,50: sem gasto não classifica", () => {
  const r = calcularRoas({ ...vazio, custo: 10, custosOperacao: 2, preco: 60, taxaPct: 20, taxaFixa: 4.5 });
  expect(r.lucro).toBeCloseTo(31.5, 2);
  expect(r.empate).toBeCloseTo(1.9, 2);
  expect(r.rentabilidade).toBeCloseTo(19.05, 2);
  expect(r.classificacao).toBeNull();
});

it("lucro negativo: nenhum ROAS se paga e o gasto está perdendo", () => {
  const r = calcularRoas({
    ...vazio, custo: 30, custosOperacao: 5, preco: 50, taxaPct: 20, taxaFixa: 4.5, impostosPct: 6, frete: 8, gastoAtual: 2,
  });
  expect(r.lucro).toBeCloseTo(-10.5, 2);
  expect(r.empate).toBeNull();
  expect(r.roasAtual).toBeCloseTo(25, 6);
  expect(r.classificacao).toBe("perdendo");
});

it("taxas do canal pelas regras da calculadora de taxas", () => {
  // 0,14 × 100 em ponto flutuante dá 14,000000000000002; a tela formata, então compara com tolerância
  const shopee = taxasDoCanal("shopee", 80);
  expect(shopee?.pct).toBeCloseTo(14, 10);
  expect(shopee?.fixa).toBe(16);
  expect(taxasDoCanal("meli_premium", 60)).toEqual({ pct: 17.5, fixa: 6.5 });
  expect(taxasDoCanal("meli_classico", 100)).toEqual({ pct: 13, fixa: 0 });
  expect(taxasDoCanal("manual", 80)).toBeNull();
});
