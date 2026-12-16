"use client";
import { MAX_AMOUNT } from "@/shared/lib/money";
import { useEffect, useRef, useState } from "react";
import { api } from "@/shared/api/client";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Field, MoneyField } from "@/shared/components/fields";
import { ErrorMessage } from "@/shared/components/feedback";
import { FormActions } from "@/shared/components/form-actions";
import { brl } from "@/shared/lib/format";
import { ProductPicker } from "@/features/catalog/components/product-picker";
import { type Product } from "@/features/catalog/types";
import { type Supply } from "@/features/supplies/types";
import { channels, isMarketplace, referenceLabel, type Sale } from "@/features/sales/types";
import { kitFor, supplyCost, type SupplyDraft } from "@/features/sales/supply-kit";

/* Corrigir uma venda (spec 030 e 042): canal, referência, data, valores, itens (quantidade, remover, adicionar) e
   insumos usados. Só o que mudou vai ao servidor; estoque e insumos são corrigidos pela diferença. */

type Row = { key: string; id?: string; product_id: string; name: string; quantity: number; unit_price: string };

const hoje = () => new Date().toLocaleDateString("en-CA");

export function EditSaleDialog({ sale, products, supplies, onSaved, onClose }: {
  sale: Sale; products: Product[]; supplies: Supply[]; onSaved: (sale: Sale) => void; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const sending = useRef(false);
  const attempt = useRef({ body: "", key: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [rows, setRows] = useState<Row[]>(() =>
    sale.items.map((i) => ({
      key: i.id, id: i.id, product_id: i.product, name: i.product_name, quantity: i.quantity, unit_price: i.unit_price,
    })),
  );
  // insumos: começam com o que foi pedido na venda; só vão ao servidor se a pessoa mexer neles
  const [used, setUsed] = useState<SupplyDraft[]>(() =>
    (sale.supplies || []).map((u) => ({ supply_id: u.supply, quantity: u.requested })),
  );
  const [touched, setTouched] = useState(false);
  const [channel, setChannel] = useState(sale.channel);
  useEffect(() => { dialog.current?.showModal(); }, []);

  const setRow = (key: string, patch: Partial<Row>) =>
    setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const editUsed = (next: SupplyDraft[]) => { setUsed(next); setTouched(true); };
  const kit = kitFor(rows, products);
  // insumos que já estão na venda aparecem mesmo que a lista geral não os traga (inativo, filamento antigo)
  const choices = [
    ...supplies,
    ...(sale.supplies || [])
      .filter((u) => !supplies.some((s) => s.id === u.supply))
      .map((u) => ({ id: u.supply, name: u.supply_name, quantity: 0, unit: "", unit_cost: null }) as unknown as Supply),
  ];
  // estimativa: o que fica igual mantém o custo da venda; o que sobe sai pelo custo de hoje; o que desce devolve
  const before = new Map((sale.supplies || []).map((u) => [u.supply, u]));
  const estimate = used.reduce((sum, u) => {
    const old = before.get(u.supply_id);
    if (!old) return sum + supplyCost(u, supplies.find((s) => s.id === u.supply_id));
    if (u.quantity <= old.taken) {
      // a menos: voltam primeiro as unidades que saíram com custo (mesma regra do servidor)
      const costed = old.taken - old.zero_cost_qty;
      const backCosted = Math.min(old.taken - u.quantity, costed);
      return sum + (costed ? (Number(old.cost_total) * (costed - backCosted)) / costed : 0);
    }
    const extra = supplyCost({ supply_id: u.supply_id, quantity: u.quantity - old.taken }, supplies.find((s) => s.id === u.supply_id));
    return sum + Number(old.cost_total) + extra;
  }, 0);

  return (
    <dialog ref={dialog} aria-labelledby="edit-sale-title"
      className="m-auto w-[min(96vw,48rem)] max-h-[92dvh] overflow-y-auto rounded-xl border bg-card p-5 text-card-foreground shadow-lg backdrop:bg-black/50"
      onCancel={(e) => { e.preventDefault(); if (!sending.current) onClose(); }}>
      <h2 id="edit-sale-title">Editar pedido</h2>
      <p className="text-sm text-muted-foreground mb-4">
        Corrija canal, data, valores, produtos, quantidades e insumos. Produtos e insumos a menos voltam ao estoque;
        a mais saem do estoque. Sem estoque do produto, nada é salvo.
        {sale.external_id && " A correção é só na sua loja e mantém a ligação com o pedido do marketplace."}
      </p>
      {sale.received_at && <p className="mb-4 text-sm">
        Pedido já recebido: líquido atual de {brl(sale.net)}. Ao salvar, a diferença será registrada
        como entrada ou saída no Caixa, com a data de hoje.
      </p>}
      <form onSubmit={async (e) => {
        e.preventDefault();
        if (sending.current) return;
        const fields = new FormData(e.currentTarget);
        const original = new Map(sale.items.map((i) => [i.id, i]));
        const body = JSON.stringify({
          expected_updated_at: sale.updated_at,
          channel: fields.get("edit-channel"), reference: fields.get("edit-reference"),
          sold_on: fields.get("edit-sold_on"),
          discount: fields.get("edit-discount"), platform_fee: fields.get("edit-platform_fee"),
          shipping_cost: fields.get("edit-shipping_cost"),
          ads_withheld: fields.get("edit-ads_withheld"),
          items: rows.filter((r) => r.product_id).map((r) =>
            r.id
              ? { id: r.id, unit_price: r.unit_price,
                  ...(r.quantity !== original.get(r.id)?.quantity ? { quantity: r.quantity } : {}) }
              : { product_id: r.product_id, quantity: r.quantity, unit_price: r.unit_price }),
          remove_items: sale.items.filter((i) => !rows.some((r) => r.id === i.id)).map((i) => i.id),
          ...(touched ? { supplies: used.filter((u) => u.supply_id) } : {}),
        });
        if (attempt.current.body !== body) attempt.current = { body, key: crypto.randomUUID() };
        sending.current = true;
        setBusy(true); setError("");
        try {
          const saved = await api<Sale>(`sales/${sale.id}`, { method: "PATCH",
            body: JSON.stringify({ ...JSON.parse(body), request_key: attempt.current.key }) });
          onSaved(saved);
        } catch (err) { setError((err as Error).message); }
        finally { sending.current = false; setBusy(false); }
      }}>
        <fieldset disabled={busy} className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-4">
            <div><label htmlFor="edit-channel">Canal de venda</label>
              <select id="edit-channel" name="edit-channel" value={channel} autoFocus
                onChange={(e) => setChannel(e.target.value)}>
                {Object.entries(channels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <div><label htmlFor="edit-sold_on">Data do pedido</label>
              <Input id="edit-sold_on" name="edit-sold_on" type="date" required max={hoje()} defaultValue={sale.sold_on} />
            </div>
            <Field name="edit-reference" label={referenceLabel(channel)} required={isMarketplace(channel)}
              value={sale.reference} maxLength={100} />
          </div>

          <div className="border rounded-md p-4">
            <h3>Produtos</h3>
            {rows.map((r, index) => (
              <div key={r.key} className="grid grid-cols-2 md:grid-cols-[2fr_1fr_1fr_auto] gap-3 items-start border-b pb-3 mb-3">
                <div className="col-span-2 md:col-span-1">
                  <label htmlFor={`edit-item-${index}`}>Produto</label>
                  {r.id ? (
                    <p id={`edit-item-${index}`} className="mt-2">{r.name}</p>
                  ) : (
                    <ProductPicker id={`edit-item-${index}`} required
                      products={products.filter((p) => p.id === r.product_id || !rows.some((o) => o.product_id === p.id))}
                      value={r.product_id}
                      onChange={(id, p) => setRow(r.key, { product_id: id, name: p?.name || "", unit_price: Number(p?.sale_price) > 0 ? String(p?.sale_price) : "" })} />
                  )}
                </div>
                <div>
                  <label htmlFor={`edit-qty-${index}`}>Quantidade</label>
                  <Input id={`edit-qty-${index}`} type="number" min="1" step="1" required value={r.quantity}
                    onChange={(e) => setRow(r.key, { quantity: Number(e.target.value) })} />
                </div>
                <div>
                  <label htmlFor={`edit-price-${index}`}>Preço unitário (R$)</label>
                  <Input id={`edit-price-${index}`} type="number" min="0.01" max={MAX_AMOUNT} step="0.01" required value={r.unit_price}
                    onChange={(e) => setRow(r.key, { unit_price: e.target.value })} />
                </div>
                <Button type="button" variant="ghost" className="md:mt-(--label-offset)" disabled={rows.length === 1}
                  onClick={() => setRows((all) => all.filter((o) => o.key !== r.key))}>
                  Remover
                </Button>
              </div>
            ))}
            <Button type="button" variant="outline"
              onClick={() => setRows((all) => [...all, { key: crypto.randomUUID(), product_id: "", name: "", quantity: 1, unit_price: "" }])}>
              Adicionar produto
            </Button>
          </div>

          <div className="border rounded-md p-4">
            <h3>Embalagens e insumos usados</h3>
            <p className="text-sm text-muted-foreground mb-3">
              A menos volta ao saldo; a mais sai do saldo (se faltar, baixa até onde tem e avisa). O que não mudar fica
              com o custo de quando o pedido foi registrado.
            </p>
            {used.map((u, index) => {
              const old = before.get(u.supply_id);
              return (
                <div key={index} className="grid grid-cols-2 md:grid-cols-[2fr_1fr_auto] gap-3 items-start mb-3">
                  <div className="col-span-2 md:col-span-1">
                    <label htmlFor={`edit-sup-${index}`}>Insumo</label>
                    <select id={`edit-sup-${index}`} value={u.supply_id} required
                      onChange={(e) => editUsed(used.map((o, i) => (i === index ? { ...o, supply_id: e.target.value } : o)))}>
                      <option value="">Escolha…</option>
                      {choices
                        .filter((s) => s.id === u.supply_id || !used.some((o) => o.supply_id === s.id))
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}{s.unit ? ` — saldo ${s.quantity} ${s.unit}` : ""}
                            {s.unit_cost != null ? ` · ${brl(s.unit_cost)} cada` : ""}
                          </option>
                        ))}
                    </select>
                    {old && old.taken < old.requested && (
                      <p className="text-xs text-muted-foreground mt-1">Faltou {old.requested - old.taken} quando o pedido foi registrado.</p>
                    )}
                  </div>
                  <div>
                    <label htmlFor={`edit-supq-${index}`}>Quantidade</label>
                    <Input id={`edit-supq-${index}`} type="number" min="1" step="1" required value={u.quantity}
                      onChange={(e) => editUsed(used.map((o, i) => (i === index ? { ...o, quantity: Number(e.target.value) } : o)))} />
                  </div>
                  <Button type="button" variant="ghost" className="mt-(--label-offset)" onClick={() => editUsed(used.filter((_, i) => i !== index))}>
                    Remover
                  </Button>
                </div>
              );
            })}
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" variant="outline" disabled={used.length >= choices.length}
                onClick={() => editUsed([...used, { supply_id: "", quantity: 1 }])}>
                Adicionar insumo
              </Button>
              {kit.length > 0 && (
                <Button type="button" variant="ghost" onClick={() => editUsed(kit)}>
                  Voltar para a embalagem padrão
                </Button>
              )}
              <p className="text-sm text-muted-foreground">
                {touched
                  ? <>Custo estimado: <strong className="money">{brl(estimate)}</strong> (sai do lucro)</>
                  : <>Custo atual: <strong className="money">{brl(sale.supplies_cost)}</strong></>}
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MoneyField name="edit-discount" label="Desconto (R$)" value={sale.discount} />
            <MoneyField name="edit-platform_fee" label="Taxas (R$)" value={sale.platform_fee} />
            <MoneyField name="edit-shipping_cost" label="Frete da loja (R$)" value={sale.shipping_cost} />
            <MoneyField name="edit-ads_withheld" label="Recarga de Ads retida (R$)" value={sale.ads_withheld} />
          </div>
          <ErrorMessage message={error} />
          <FormActions>
            <Button disabled={busy}>{busy ? "Salvando…" : "Salvar alterações"}</Button>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancelar</Button>
          </FormActions>
        </fieldset>
      </form>
    </dialog>
  );
}
