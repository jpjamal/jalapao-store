/* Spec 053-C5: o texto dos gráficos do Caixa diz a conclusão, e o saldo tem sinal escrito (não só cor). */
import { expect, it } from "vitest";
import { monthlyCashSummary, outflowSummary, saldoTexto } from "@/features/finance/charts";

const nbsp = (s: string) => s.replace(/ /g, " ");

it("saldo com sinal", () => {
  expect(nbsp(saldoTexto("70.00"))).toBe("+R$ 70,00");
  expect(nbsp(saldoTexto("-15.50"))).toBe("−R$ 15,50");
  expect(nbsp(saldoTexto("0.00"))).toBe("R$ 0,00");
  expect(nbsp(saldoTexto("1250.00", true))).toBe("+R$ 1,3 mil");
});

it("conclusão dos 12 meses", () => {
  const meses = [
    { month: "2026-10", in_total: "0.00", out_total: "15.50", balance: "-15.50", partial: false },
    { month: "2026-11", in_total: "100.00", out_total: "30.00", balance: "70.00", partial: true },
  ];
  expect(nbsp(monthlyCashSummary(meses))).toBe(
    "Nos últimos 12 meses entraram R$ 100,00 e saíram R$ 45,50, saldo de +R$ 54,50. Em nov/26 (até hoje), saldo de +R$ 70,00.",
  );
  expect(monthlyCashSummary(meses.map((m) => ({ ...m, in_total: "0", out_total: "0" })))).toBe(
    "Nenhum lançamento nos últimos 12 meses.",
  );
});

it("conclusão das saídas: a maior categoria de verdade e o que falta classificar", () => {
  const rows = [
    { category: "a", category_name: "Frete", total: "50.00", is_unclassified: false },
    { category: "b", category_name: "Aluguel", total: "30.00", is_unclassified: false },
    { category: "c", category_name: "A classificar", total: "20.00", is_unclassified: true },
  ];
  expect(nbsp(outflowSummary(rows))).toBe(
    'Saíram R$ 100,00 no período; a maior saída é Frete, com R$ 50,00 (50%). R$ 20,00 ainda estão em "A classificar".',
  );
  expect(outflowSummary([])).toBe("Nenhuma saída no período.");
});
