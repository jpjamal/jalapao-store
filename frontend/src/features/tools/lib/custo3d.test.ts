/* Spec 049-C1: custo de impressão 3D com os exemplos de docs/custo-impressao-3d.md e das specs 024 e 041. */
import { describe, expect, it } from "vitest";
import { brl, calcular, composicaoCusto, horasTexto, num } from "@/features/tools/lib/custo3d";

const maquina = { consumo: 200, kwh: 1.56, maoDeObra: 0, custoFixo: 0, margem: 100 };

it("conferência com a 3D Prime: 115 R$/kg, 45 g, 200 W, 5,3 h, kWh 1,56, margem 100%", () => {
  const r = calcular({ ...maquina, precoKg: 115, gramas: 45, horas: 5.3, minutos: 0 });
  expect(r.filamento).toBeCloseTo(5.175, 6);
  expect(r.energia).toBeCloseTo(1.6536, 4);
  expect(r.custoTotal).toBeCloseTo(6.83, 2);
  expect(r.precoFinal).toBeCloseTo(13.66, 2);
  expect(r.completo).toBe(true);
});

it("peça multicolor (spec 024): 30 g a R$ 0,10 + 12 g a R$ 0,0899, 2 h a 200 W", () => {
  const r = calcular({
    ...maquina, precoKg: 999, gramas: 999, horas: 2, minutos: 0,
    filamentos: [{ gramas: 30, precoRolo: 100, pesoRolo: 1000 }, { gramas: 12, precoRolo: 89.9, pesoRolo: 1000 }],
  });
  expect(r.filamento).toBeCloseTo(4.0788, 6);
  expect(r.gramasTotal).toBe(42);
  expect(r.custoTotal).toBeCloseTo(4.7028, 4);
  expect(r.precoFinal).toBeCloseTo(9.41, 2);
});

it("componentes da peça (spec 041): 120 g + 2 LEDs de 3,50 + 4 parafusos de 0,10", () => {
  const r = calcular({
    ...maquina, precoKg: 0, gramas: 0, horas: 2, minutos: 0,
    filamentos: [{ gramas: 120, precoRolo: 100, pesoRolo: 1000 }],
    componentes: [{ quantidade: 2, custo: 3.5 }, { quantidade: 4, custo: 0.1 }],
  });
  expect(r.componentes).toBeCloseTo(7.4, 6);
  expect(r.custoTotal).toBeCloseTo(20.02, 2);
  expect(r.precoFinal).toBeCloseTo(40.05, 2);
});

it("tempo 2,3 h é 2 h 18 min; número aceita vírgula e ignora negativo", () => {
  expect(horasTexto(2.3)).toBe("2 h 18 min");
  expect(num("1,5")).toBe(1.5);
  expect(num(-3)).toBe(0);
  expect(brl(1234.5).replace(/\s/g, " ")).toBe("R$ 1.234,50");
});

/* Spec 053-C2: "Do que é feito o custo" — as partes somam o preço sugerido. */
describe("053-C2 composicaoCusto", () => {
  it("filamento + componentes + energia + mão de obra + custos fixos + margem = preço final", () => {
    const r = calcular({
      precoKg: 120, gramas: 85, consumo: 150, horas: 4, minutos: 30, kwh: 0.9, maoDeObra: 5, custoFixo: 2,
      margem: 60, componentes: [{ quantidade: 2, custo: 1.25 }],
    } as Parameters<typeof calcular>[0]);
    const parts = composicaoCusto(r);
    expect(parts.map((p) => p.label)).toEqual(["Filamento", "Componentes", "Energia", "Mão de obra", "Custos fixos", "Margem"]);
    expect(parts.reduce((t, p) => t + p.value, 0)).toBeCloseTo(r.precoFinal, 10);
    expect(parts.at(-1)!.kind).toBe("profit");
  });

  it("partes zeradas saem da barra", () => {
    const r = calcular({ precoKg: 100, gramas: 10, consumo: 100, horas: 1, kwh: 1 } as Parameters<typeof calcular>[0]);
    expect(composicaoCusto(r).map((p) => p.label)).toEqual(["Filamento", "Energia"]);
  });
});
