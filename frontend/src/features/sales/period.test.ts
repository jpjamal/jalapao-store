/* Spec 058-C2: datas dos atalhos de período do histórico de vendas, no dia local. */
import { expect, it } from "vitest";
import { intervaloDoPeriodo } from "@/features/sales/period";

const dia = (a: number, m: number, d: number) => new Date(a, m - 1, d, 23, 30); // fim do dia local: não vira UTC

it("Este mês vai do dia 1 até hoje", () => {
  expect(intervaloDoPeriodo("mes", dia(2026, 12, 10))).toEqual({ date_from: "2026-12-01", date_to: "2026-12-10" });
});

it("Mês passado é o mês anterior inteiro", () => {
  expect(intervaloDoPeriodo("mes_passado", dia(2026, 12, 10))).toEqual({
    date_from: "2026-11-01", date_to: "2026-11-30",
  });
  expect(intervaloDoPeriodo("mes_passado", dia(2028, 3, 31))).toEqual({
    date_from: "2028-02-01", date_to: "2028-02-29",
  });
});

it("em janeiro, Mês passado é dezembro do ano anterior", () => {
  expect(intervaloDoPeriodo("mes_passado", dia(2027, 1, 5))).toEqual({
    date_from: "2026-12-01", date_to: "2026-12-31",
  });
});

it("Todas e Personalizado não mandam data", () => {
  expect(intervaloDoPeriodo("", dia(2026, 12, 10))).toEqual({ date_from: "", date_to: "" });
  expect(intervaloDoPeriodo("personalizado", dia(2026, 12, 10))).toEqual({ date_from: "", date_to: "" });
});
