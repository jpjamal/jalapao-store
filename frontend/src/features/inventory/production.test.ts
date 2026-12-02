/* Spec 055: aviso de produção 3D no Ajustar inventário e a conta do que a produção baixa (a mesma da tela de
   produção). */
import { expect, it } from "vitest";
import { type Product } from "@/features/catalog/types";
import { composition, linhaInsumo, productionHint, productionLink } from "@/features/inventory/production";

const luminaria = {
  id: "p1",
  printing: {
    filaments: [{ filament_name: "PLA Preto", grams: "120.5" }],
    components: [{ supply_name: "Led 001 3 tons", unit: "un", quantity: 1 }],
  },
} as unknown as Product;
const so_led = { id: "p2", printing: { filaments: [], components: [{ supply_name: "Led", unit: "un", quantity: 2 }] } } as unknown as Product;
const vazio = { id: "p3", printing: { filaments: [], components: [] } } as unknown as Product;
const revenda = { id: "p4", printing: null } as unknown as Product;

it("055-C3: filamento em gramas para cima, componentes por peça", () => {
  expect(composition(luminaria, 2)).toEqual([
    { name: "PLA Preto", amount: 241, unit: "g" },
    { name: "Led 001 3 tons", amount: 2, unit: "un" },
  ]);
  expect(composition(luminaria, 3)[0].amount).toBe(362); // 361,5 → 362
  expect(composition(luminaria, 0)).toEqual([]);
  expect(composition(revenda, 2)).toEqual([]);
  expect(linhaInsumo({ name: "PLA Preto", amount: 1200, unit: "g" })).toBe("1.200 g de PLA Preto");
  expect(linhaInsumo({ name: "Led", amount: 6, unit: "un" })).toBe("6× Led");
});

it("055-C1: aviso só para peça 3D com entrada", () => {
  expect(productionHint(luminaria, 2)).toEqual({ uses: composition(luminaria, 2) });
  expect(productionHint(so_led, 1)).toEqual({ uses: [{ name: "Led", amount: 2, unit: "un" }] });
  // peça 3D sem nada cadastrado ainda avisa (o filamento deveria estar cadastrado)
  expect(productionHint(vazio, 1)).toEqual({ uses: [] });
  expect(productionHint(luminaria, -1)).toBeNull();
  expect(productionHint(luminaria, 0)).toBeNull();
  expect(productionHint(revenda, 5)).toBeNull();
  expect(productionHint(null, 5)).toBeNull();
});

it("055-C2: link para a produção preenchida", () => {
  expect(productionLink("p1", 2)).toBe("/entradas?nova=1&origem=producao&produto=p1&quantidade=2");
});
