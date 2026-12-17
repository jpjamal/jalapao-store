import { type Product } from "@/features/catalog/types";

/* Kit (spec 069): conta de apoio do formulário. A quantidade e o custo que valem vêm do servidor. */
export type KitPartLine = { uid: string; part: string; quantity: string };

/* Custo de uma unidade da peça: o médio do estoque ou, sem estoque, o do cadastro (a mesma regra do servidor). */
export const unitCost = (p: Product) => Number(p.quantity > 0 ? p.average_cost : p.cost_price);

export function kitSummary(lines: KitPartLine[], products: Product[]) {
  const chosen = lines
    .map((l) => ({ product: products.find((p) => p.id === l.part), quantity: Number(l.quantity) }))
    .filter((l): l is { product: Product; quantity: number } => !!l.product && l.quantity > 0);
  if (!chosen.length) return null;
  return {
    cost: chosen.reduce((sum, l) => sum + unitCost(l.product) * l.quantity, 0),
    available: Math.min(...chosen.map((l) => (l.product.active ? Math.floor(l.product.quantity / l.quantity) : 0))),
  };
}

/* "1× Carregador 30W + 2× Cabo" */
export const kitText = (p: Product) =>
  (p.kit_parts || []).map((l) => `${l.quantity}× ${l.part_name}`).join(" + ");
