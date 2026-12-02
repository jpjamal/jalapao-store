/* O que a produção de uma peça 3D tira dos insumos, para mostrar na tela (spec 041; a baixa de verdade é no
   backend, `production_requirements`). Usado na tela de produção e no aviso do Ajustar inventário (spec 055). */
import { type Product } from "@/features/catalog/types";

export type InsumoUsado = { name: string; amount: number; unit: string };

/* Filamento em gramas (para cima) e componentes, para `quantity` peças. */
export function composition(product: Pick<Product, "printing"> | null | undefined, quantity: number): InsumoUsado[] {
  const p = product?.printing;
  if (!p || !(quantity > 0)) return [];
  return [
    ...(p.filaments || []).map((l) => ({
      name: l.filament_name,
      amount: Math.ceil(Number(l.grams) * quantity - 1e-9),
      unit: "g",
    })),
    ...(p.components || []).map((l) => ({ name: l.supply_name, amount: l.quantity * quantity, unit: l.unit })),
  ];
}

/* "360 g de PLA Preto" no filamento; "6× LED 001" nos componentes */
export const linhaInsumo = (l: InsumoUsado) =>
  l.unit === "g"
    ? `${l.amount.toLocaleString("pt-BR")} g de ${l.name}`
    : `${l.amount.toLocaleString("pt-BR")}× ${l.name}`;

/* Entrada de peça 3D pelo Ajustar inventário não baixa insumos (spec 055): devolve o que a produção baixaria,
   ou null quando não cabe aviso (saída, zero ou produto sem parâmetros 3D). */
export function productionHint(
  product: Pick<Product, "printing"> | null | undefined,
  delta: number,
): { uses: InsumoUsado[] } | null {
  if (!product?.printing || !(delta > 0)) return null;
  return { uses: composition(product, delta) };
}

/* Compras e produção com o formulário de produção aberto e preenchido (specs 051 e 055). */
export function productionLink(productId: string, quantity: number) {
  const q = new URLSearchParams({ nova: "1", origem: "producao", produto: productId, quantidade: String(quantity) });
  return `/entradas?${q}`;
}
