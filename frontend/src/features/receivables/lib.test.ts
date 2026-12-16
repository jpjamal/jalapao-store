import { expect, it } from "vitest";
import { cameInSummary, daysSince, monthRange, ordersSummary } from "@/features/receivables/lib";

const plain = (s: string) => s.replace(/\u00a0/g, " ");
const mes = (month: string, received: string, pending: string, came_in: string) => ({ month, partial: false, received, pending, came_in });

it("o mês vira o primeiro e o último dia, também em fevereiro bissexto", () => {
  expect(monthRange("2028-02")).toEqual({ date_from: "2028-02-01", date_to: "2028-02-29" });
  expect(monthRange("")).toEqual({ date_from: "", date_to: "" });
});

it("conta os dias desde o pedido pelo calendário local", () => {
  expect(daysSince("2026-12-01", new Date(2026, 11, 16, 23, 50))).toBe(15);
  expect(daysSince("2026-12-17", new Date(2026, 11, 16))).toBe(0);
});

it("os textos dos gráficos dizem a conclusão", () => {
  const monthly = [mes("2026-11", "100.00", "0.00", "0.00"), mes("2026-12", "0.00", "40.00", "100.00")];
  expect(plain(ordersSummary(monthly))).toBe("Falta receber: R$ 40,00 dos pedidos de dez/26.");
  expect(plain(cameInSummary(monthly))).toBe("O mês em que mais entrou dinheiro foi dez/26: R$ 100,00.");
});
