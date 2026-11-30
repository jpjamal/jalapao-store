import { Button } from "@/shared/ui/button";
import { type Sale } from "@/features/sales/types";

/* Próximas ações depois de registrar a venda (spec 051): receber, etiqueta (quando tem ZPL) e nova venda. */
export function NextActions({
  sale,
  onReceive,
  onLabel,
  onNew,
}: {
  sale: Sale;
  onReceive: () => void;
  onLabel: () => void;
  onNew: () => void;
}) {
  return (
    <div className="flex flex-wrap gap-2 mb-4" aria-label="Próximas ações desta venda">
      {!sale.received_at && <Button size="sm" onClick={onReceive}>Marcar como recebida</Button>}
      {sale.has_label && <Button size="sm" variant="outline" onClick={onLabel}>Etiqueta</Button>}
      <Button size="sm" variant="outline" onClick={onNew}>Nova venda</Button>
    </div>
  );
}
