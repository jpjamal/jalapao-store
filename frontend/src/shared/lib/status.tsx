/* Situação → selo (spec 052). Um lugar só para o texto, a cor e o ícone de cada situação das listas. */
import {
  CheckCircle2, CircleSlash, Clock, FilePen, Package, PackageX, PauseCircle, RefreshCw, Send, ShoppingCart, TrendingDown, Undo2,
  XCircle,
} from "lucide-react";
import { Badge, type BadgeTone } from "@/shared/ui/badge";

type Status = { label: string; tone: BadgeTone; Icon: typeof Clock };

export const STATUS = {
  received: { label: "Recebido", tone: "success", Icon: CheckCircle2 },
  receivable: { label: "A receber", tone: "warning", Icon: Clock },
  cancelled: { label: "Cancelada", tone: "danger", Icon: XCircle },
  paid: { label: "Paga", tone: "success", Icon: CheckCircle2 },
  payable: { label: "A pagar", tone: "warning", Icon: Clock },
  active: { label: "Ativo", tone: "success", Icon: CheckCircle2 },
  inactive: { label: "Inativo", tone: "neutral", Icon: CircleSlash },
  draft: { label: "Rascunho", tone: "neutral", Icon: FilePen },
  published: { label: "Publicado", tone: "info", Icon: Send },
  outOfStock: { label: "Sem estoque", tone: "danger", Icon: PackageX },
  // spec 054: margem e cobertura do estoque
  belowCost: { label: "Abaixo do custo", tone: "danger", Icon: TrendingDown },
  reorder: { label: "Repor", tone: "warning", Icon: RefreshCw },
  // spec 062: insumo que acabou
  buy: { label: "Comprar", tone: "warning", Icon: ShoppingCart },
  idle: { label: "Parado", tone: "neutral", Icon: PauseCircle },
  // spec 075: situação de uma unidade com número de série
  available: { label: "Na loja", tone: "info", Icon: Package },
  sold: { label: "Vendida", tone: "success", Icon: CheckCircle2 },
  returned: { label: "Devolvida", tone: "warning", Icon: Undo2 },
  void: { label: "Entrada cancelada", tone: "danger", Icon: XCircle },
} satisfies Record<string, Status>;

export type StatusKey = keyof typeof STATUS;

export function StatusBadge({ status, label, className }: { status: StatusKey; label?: string; className?: string }) {
  const s = STATUS[status];
  return (
    <Badge tone={s.tone} className={className}>
      <s.Icon size={14} aria-hidden />
      {label ?? s.label}
    </Badge>
  );
}
