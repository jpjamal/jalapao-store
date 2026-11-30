/* Por quanto tempo o estoque dura (spec 054): só apresentação. A conta (vendidos em 60 dias, dias que dura) vem da
   API; aqui sai o texto da célula, o selo e a conta por extenso da janela do produto. */

export const WINDOW_DAYS = 60;
export const REORDER_DAYS = 15;

type Cobertura = { quantity: number; sold_60d: number; days_left: number | null };

/* "Repor" abaixo de 15 dias; "Parado" com saldo e sem venda na janela; sem saldo, nada (a linha já diz "Sem
   estoque"). */
export function coverageStatus(p: Cobertura): "reorder" | "idle" | null {
  if (p.quantity <= 0) return null;
  if (!p.sold_60d) return "idle";
  if (p.days_left != null && p.days_left < REORDER_DAYS) return "reorder";
  return null;
}

export function coverageCell(p: Cobertura): string {
  if (p.quantity <= 0 || p.days_left == null) return "—";
  return `≈ ${p.days_left} ${p.days_left === 1 ? "dia" : "dias"}`;
}

const porDia = (n: number) => (n / WINDOW_DAYS).toLocaleString("pt-BR", { maximumFractionDigits: 2 });

/* "Vendeu 14 em 60 dias, 0,23 por dia; 11 em estoque duram cerca de 47 dias" */
export function coverageText(p: Cobertura): string {
  if (!p.sold_60d) {
    return p.quantity > 0
      ? `Nenhuma venda nos últimos ${WINDOW_DAYS} dias; ${p.quantity} em estoque parados.`
      : `Nenhuma venda nos últimos ${WINDOW_DAYS} dias e sem estoque.`;
  }
  const ritmo = `Vendeu ${p.sold_60d} em ${WINDOW_DAYS} dias, ${porDia(p.sold_60d)} por dia`;
  if (p.quantity <= 0) return `${ritmo}; sem estoque.`;
  return `${ritmo}; ${p.quantity} em estoque duram cerca de ${p.days_left} ${p.days_left === 1 ? "dia" : "dias"}.`;
}
