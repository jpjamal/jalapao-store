/* Spec 054-C3: o selo e a conta por extenso de quanto o estoque dura. */
import { expect, it } from "vitest";
import { coverageCell, coverageStatus, coverageText } from "@/features/inventory/coverage";

it("selo: repor abaixo de 15 dias, parado sem venda, nada sem estoque", () => {
  expect(coverageStatus({ quantity: 3, sold_60d: 30, days_left: 6 })).toBe("reorder");
  expect(coverageStatus({ quantity: 11, sold_60d: 14, days_left: 47 })).toBeNull();
  expect(coverageStatus({ quantity: 7, sold_60d: 0, days_left: null })).toBe("idle");
  expect(coverageStatus({ quantity: 0, sold_60d: 5, days_left: null })).toBeNull();
});

it("célula e texto por extenso", () => {
  expect(coverageCell({ quantity: 11, sold_60d: 14, days_left: 47 })).toBe("≈ 47 dias");
  expect(coverageCell({ quantity: 1, sold_60d: 60, days_left: 1 })).toBe("≈ 1 dia");
  expect(coverageCell({ quantity: 7, sold_60d: 0, days_left: null })).toBe("—");
  expect(coverageText({ quantity: 11, sold_60d: 14, days_left: 47 })).toBe(
    "Vendeu 14 em 60 dias, 0,23 por dia; 11 em estoque duram cerca de 47 dias.",
  );
  expect(coverageText({ quantity: 7, sold_60d: 0, days_left: null })).toBe(
    "Nenhuma venda nos últimos 60 dias; 7 em estoque parados.",
  );
  expect(coverageText({ quantity: 0, sold_60d: 5, days_left: null })).toBe("Vendeu 5 em 60 dias, 0,08 por dia; sem estoque.");
});
