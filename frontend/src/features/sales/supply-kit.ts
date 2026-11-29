import { type Product } from "@/features/catalog/types";
import { type Supply } from "@/features/supplies/types";

export type Draft = { product_id: string; quantity: number; unit_price: string };
export type SupplyDraft = { supply_id: string; quantity: number };

/* Embalagem padrão dos produtos da venda (spec 040): kit de cada produto × quantidade, somado por insumo. */
export function kitFor(items: Pick<Draft, "product_id" | "quantity">[], products: Product[]): SupplyDraft[] {
  const total = new Map<string, number>();
  for (const item of items) {
    const product = products.find((p) => p.id === item.product_id);
    for (const line of product?.default_supplies || []) {
      total.set(line.supply, (total.get(line.supply) || 0) + line.quantity * Math.max(1, item.quantity || 1));
    }
  }
  return [...total].map(([supply_id, quantity]) => ({ supply_id, quantity }));
}

/* Custo que a venda vai descontar do lucro (spec 040): a parte sem custo do saldo sai primeiro; filamento
   sai sem custo. É uma estimativa da tela: o valor certo é calculado e congelado pelo servidor. */
export function supplyCost(line: SupplyDraft, supply: Supply | undefined): number {
  if (!supply || supply.category_is_filament || supply.unit_cost == null) return 0;
  const taken = Math.min(line.quantity || 0, supply.quantity);
  const costed = Math.max(0, taken - Math.min(supply.uncosted, taken));
  return costed * Number(supply.unit_cost);
}

/* "2026-11-29" → "29/11/2026", sem passar por Date (que mudaria o dia pelo fuso) */
export const diaBr = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");
