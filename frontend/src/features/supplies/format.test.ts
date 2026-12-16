/* Spec 062: texto da duração média do insumo. */
import { expect, it } from "vitest";
import { duracaoTexto } from "@/features/supplies/format";

it("062-C5: duração média em dias", () => {
  expect(duracaoTexto(null)).toBe("");
  expect(duracaoTexto(1)).toBe("dura cerca de 1 dia");
  expect(duracaoTexto(40)).toBe("dura cerca de 40 dias");
});
