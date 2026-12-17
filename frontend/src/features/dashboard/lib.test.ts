/* Spec 045: textos do painel (variação com seta e texto, valor curto, mês e textos alternativos). */
import { expect, it } from "vitest";
import {
  brlCurto, channelSummary, monthLabel, monthlySummary, percent, productsSummary, resultAccount, variationText,
} from "@/features/dashboard/lib";

const sp = (s: string) => s.replace(/\s/g, " ");

it("variação em texto e com seta, nunca só pela cor (045-C6)", () => {
  expect(variationText("12.0")).toBe("↑ 12% sobre o período anterior");
  expect(variationText("-3.5")).toBe("↓ 3,5% sobre o período anterior");
  expect(variationText("2.1", "pp")).toBe("↑ 2,1 p.p. sobre o período anterior");
  expect(variationText("0.0")).toBe("igual ao período anterior");
  expect(variationText(null)).toBe("sem pedidos no período anterior");
  expect(variationText(null, "pct", "sem base de comparação")).toBe("sem base de comparação");
});

it("valor curto no eixo, mês abreviado e percentual", () => {
  expect(sp(brlCurto(1234))).toBe("R$ 1,2 mil");
  expect(monthLabel("2026-11")).toBe("nov/26");
  expect(percent("25.0")).toBe("25%");
  expect(percent(null)).toBe("—");
});

it("textos alternativos com a conclusão tirada dos dados", () => {
  const monthly = [
    { month: "2026-10", gross: "200.00", profit: "-5.00", partial: false },
    { month: "2026-11", gross: "500.00", profit: "90.00", partial: true },
  ];
  expect(sp(monthlySummary(monthly))).toBe(
    "Faturamento e lucro dos últimos 12 meses. Maior faturamento em nov/26: R$ 500,00. 1 mês teve lucro negativo.",
  );
  expect(monthlySummary([{ month: "2026-11", gross: "0.00", profit: "0.00", partial: true }])).toBe(
    "Nenhum pedido nos últimos 12 meses.",
  );
  const channels = [
    { channel: "mercado_livre", label: "Mercado Livre", gross: "620.00", profit: "100.00", count: 4 },
    { channel: "direct", label: "Boca a boca", gross: "380.00", profit: "90.00", count: 2 },
  ];
  expect(sp(channelSummary(channels))).toBe("Mercado Livre teve 62% do faturamento do período (R$ 620,00).");
  expect(channelSummary([])).toBe("Nenhum pedido neste período.");
  expect(sp(productsSummary([{ product_id: "1", name: "Caneca", quantity: 3, gross: "130.00", profit: "100.00" }])))
    .toBe("Caneca foi o produto de maior faturamento no período: R$ 130,00 em 3 unidades.");
});

it("063-C24: a conta vai do lucro real ao Resultado, com sinal e sem linha zerada", () => {
  const conta = resultAccount({
    realized_profit: "1788.54", business_result: "620.83",
    result_parts: { manual: "0.00", supplies: "-5.00", ads: "1172.71", ads_free: "0.00" },
  });
  expect(conta.map(([rotulo, valor]) => [rotulo, valor.replace(/\u00a0/g, " ")])).toEqual([
    ["Lucro real", "R$ 1.788,54"], ["Gasto com Ads", "−R$ 1.172,71"], ["Insumos que contam como despesa", "+R$ 5,00"],
    ["Resultado do negócio", "R$ 620,83"],
  ]);
});

it("o crédito grátis da Shopee abate o gasto com Ads (073-C1)", () => {
  const conta = resultAccount({
    realized_profit: "500.00", business_result: "426.00",
    result_parts: { manual: "0.00", supplies: "0.00", ads: "100.00", ads_free: "26.00" },
  });
  expect(conta.map(([rotulo, valor]) => [rotulo, valor.replace(/\u00a0/g, " ")])).toEqual([
    ["Lucro real", "R$ 500,00"], ["Gasto com Ads", "−R$ 100,00"], ["Crédito grátis da Shopee usado nos Ads", "+R$ 26,00"],
    ["Resultado do negócio", "R$ 426,00"],
  ]);
});
