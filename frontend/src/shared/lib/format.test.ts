/* Spec 049-C1: valor em reais no formato brasileiro. */
import { expect, it } from "vitest";
import { brl } from "@/shared/lib/format";

it("formata em reais, aceitando texto da API", () => {
  expect(brl(1234.56).replace(/\s/g, " ")).toBe("R$ 1.234,56");
  expect(brl("0.3").replace(/\s/g, " ")).toBe("R$ 0,30");
  expect(brl("-10").replace(/\s/g, " ")).toBe("-R$ 10,00");
});
