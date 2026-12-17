import { describe, expect, it } from "vitest";
import { kitSummary, kitText } from "@/features/catalog/kit";
import { type Product } from "@/features/catalog/types";

const product = (id: string, quantity: number, average_cost: string, cost_price: string, active = true) =>
  ({ id, quantity, average_cost, cost_price, active, name: id }) as Product;

describe("kitSummary (spec 069)", () => {
  const products = [product("carregador", 5, "20", "25"), product("cabo", 3, "8", "9"), product("fonte", 0, "0", "12")];

  it("custo é a soma das peças e o disponível é o da mais escassa", () => {
    const lines = [{ uid: "1", part: "carregador", quantity: "1" }, { uid: "2", part: "cabo", quantity: "2" }];
    expect(kitSummary(lines, products)).toEqual({ cost: 36, available: 1 });
  });

  it("peça sem estoque usa o custo do cadastro e zera o disponível", () => {
    expect(kitSummary([{ uid: "1", part: "fonte", quantity: "1" }], products)).toEqual({ cost: 12, available: 0 });
  });

  it("sem peça escolhida não mostra nada", () => {
    expect(kitSummary([{ uid: "1", part: "", quantity: "1" }], products)).toBeNull();
  });

  it("texto das peças", () => {
    const kit = { kit_parts: [{ part: "a", part_name: "Carregador", part_sku: "", quantity: 1, part_quantity: 5, part_cost: "20" },
      { part: "b", part_name: "Cabo", part_sku: "", quantity: 2, part_quantity: 3, part_cost: "8" }] } as unknown as Product;
    expect(kitText(kit)).toBe("1× Carregador + 2× Cabo");
  });
});
