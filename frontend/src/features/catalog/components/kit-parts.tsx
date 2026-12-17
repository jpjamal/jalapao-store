"use client";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { brl } from "@/shared/lib/format";
import { ProductPicker } from "@/features/catalog/components/product-picker";
import { type Product } from "@/features/catalog/types";
import { kitSummary, type KitPartLine } from "@/features/catalog/kit";

/* Peças do kit (spec 069): cada venda do kit tira estas quantidades do estoque. Kit não entra em outro kit. */
export function KitParts({
  lines,
  onChange,
  products,
  selfId,
}: {
  lines: KitPartLine[];
  onChange: (next: KitPartLine[]) => void;
  products: Product[];
  selfId?: string;
}) {
  const options = products.filter((p) => !p.is_kit && p.id !== selfId);
  const update = (uid: string, patch: Partial<KitPartLine>) =>
    onChange(lines.map((l) => (l.uid === uid ? { ...l, ...patch } : l)));
  const summary = kitSummary(lines, products);
  return (
    <div id="form-kit" className="border rounded-md p-4 mt-5">
      <h3>Peças do kit</h3>
      <p className="text-sm text-muted-foreground mb-3 max-w-[65ch]">
        O que vai junto em cada kit vendido. Na venda saem estas peças do estoque, e o custo do kit é a soma delas. Mudar a
        lista vale para as próximas vendas.
      </p>
      {lines.map((l, index) => (
        <div key={l.uid} className="grid grid-cols-2 md:grid-cols-[2fr_1fr_auto] gap-3 items-start mb-3">
          <div className="col-span-2 md:col-span-1">
            <label htmlFor={`peca-${index}`}>Peça</label>
            <ProductPicker
              id={`peca-${index}`}
              products={options.filter((p) => p.id === l.part || !lines.some((o) => o.part === p.id))}
              value={l.part}
              required
              onChange={(id) => update(l.uid, { part: id })}
            />
          </div>
          <div>
            <label htmlFor={`pecaq-${index}`}>Quantidade por kit</label>
            <Input id={`pecaq-${index}`} type="number" min="1" max="1000" step="1" required value={l.quantity}
              onChange={(e) => update(l.uid, { quantity: e.target.value })} />
          </div>
          <Button type="button" variant="ghost" className="mt-(--label-offset)"
            onClick={() => onChange(lines.filter((o) => o.uid !== l.uid))}>
            Remover
          </Button>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-4">
        <Button type="button" variant="outline"
          onClick={() => onChange([...lines, { uid: crypto.randomUUID(), part: "", quantity: "1" }])}>
          Adicionar peça
        </Button>
        {summary && (
          <p className="text-sm text-muted-foreground" aria-live="polite">
            Custo do kit: <strong className="money">{brl(summary.cost)}</strong> · dá para montar{" "}
            <strong>{summary.available}</strong>
          </p>
        )}
      </div>
    </div>
  );
}
