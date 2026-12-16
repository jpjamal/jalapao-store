"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { api, ApiError } from "@/shared/api/client";
import { brl } from "@/shared/lib/format";
import { MAX_AMOUNT } from "@/shared/lib/money";
import { type Product } from "@/features/catalog/types";
import { type Supply } from "@/features/supplies/types";
import { Card } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { MoneyField } from "@/shared/components/fields";
import { ErrorMessage } from "@/shared/components/feedback";
import { FormActions } from "@/shared/components/form-actions";
import { ProductPicker } from "@/features/catalog/components/product-picker";
import { channels, isMarketplace, referenceLabel, type Sale } from "@/features/sales/types";
import { kitFor, supplyCost, type Draft, type SupplyDraft } from "@/features/sales/supply-kit";
import { SaleLabelEditor } from "@/features/sales/components/sale-label-editor";
import { emptySaleLabel, type SaleLabelDraft } from "@/features/sales/label";
import { SaleSummary, warningText, type SalePreview } from "@/features/sales/components/sale-summary";
import { useDebounced } from "@/shared/hooks/use-list-query";
import { useApi, useLoad } from "@/shared/hooks/use-api";
import { FieldError, FormErrorsProvider, useFieldError, useFormErrors } from "@/shared/components/form-errors";
import { sugerirPreco, type LastPrices } from "@/features/sales/last-price";

/* Formulário "Registrar venda" (separado da página na spec 049, sem mudar o comportamento): itens, canal, data,
   referência, embalagens e insumos, valores e etiqueta. Avisa a página quando a venda é criada. */

const hoje = () => new Date().toLocaleDateString("en-CA");
/* Linha da venda na tela (spec 059): o preço é o digitado (`manual`) ou, sem ele, o sugerido pela última venda no
   canal escolhido, calculado na hora (trocar o canal ou terminar de carregar atualiza sozinho). `conferido` guarda
   produto, quantidade e preço do momento em que a caixinha foi marcada: mudou algum, a caixinha desmarca. */
type Linha = { product_id: string; quantity: number; manual: string | null; conferido: string | null };
const novoItem = (product_id = ""): Linha => ({ product_id, quantity: 1, manual: null, conferido: null });
const assinatura = (l: Linha, preco: string) => `${l.product_id}|${l.quantity}|${preco}`;

/* Caixinha "Conferi o preço" de um item: obrigatória, com a mensagem no próprio item. */
function ConferirPreco({ index, checked, onChange }: { index: number; checked: boolean; onChange: (v: boolean) => void }) {
  const field = `items.${index}.conferido`;
  const { message, props } = useFieldError(field);
  return (
    <div>
      {/* caixa e rótulo lado a lado num div: o `label` global é bloco com margem embaixo */}
      <div className="flex items-center gap-2">
        <input id={`conferido-${index}`} type="checkbox" required data-missing="Confira o preço deste item."
          checked={checked} onChange={(e) => onChange(e.target.checked)} {...props} />
        <label htmlFor={`conferido-${index}`} className="cursor-pointer" style={{ marginBottom: 0 }}>
          Conferi o preço
        </label>
      </div>
      <FieldError field={field} message={message} />
    </div>
  );
}
const VALORES_INICIAIS = { channel: "direct", discount: "0", platform_fee: "0", shipping_cost: "0" };

export function SaleForm({
  products,
  supplies,
  suppliesError,
  initialProduct,
  onCreated,
}: {
  /* atalho "Vender" da janela do produto (spec 051): o formulário já abre com ele */
  initialProduct?: Product;
  products: Product[];
  /* insumos que a loja pode usar na venda (caixa, etiqueta…); sem permissão a lista vem vazia */
  supplies: Supply[];
  /* por que a lista de insumos veio vazia: falha ao carregar (ex.: sem permissão) */
  suppliesError: string;
  onCreated: (sale: Sale) => void;
}) {
  const form = useFormErrors();
  /* Estoque insuficiente vem como `quantity`, com o nome do produto na mensagem: o erro vai para a linha dele. */
  function reportSaleError(err: unknown) {
    if (err instanceof ApiError && err.fields.quantity) {
      const { quantity: msg, ...rest } = err.fields;
      const row = items.findIndex((it) => {
        const name = products.find((p) => p.id === it.product_id)?.name;
        return !!name && msg.includes(name);
      });
      return form.report(new ApiError(err.message, { ...rest, [`items.${Math.max(row, 0)}.quantity`]: msg }, err.status));
    }
    return form.report(err);
  }
  const [linhas, setLinhas] = useState<Linha[]>(() => [novoItem(initialProduct?.id)]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // insumos escolhidos à mão; enquanto a pessoa não mexe neles (null), seguem a embalagem padrão dos produtos
  // (spec 040), calculada a partir dos itens
  const [editedSupplies, setEditedSupplies] = useState<SupplyDraft[] | null>(null);
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [reference, setReference] = useState("");
  const automaticReference = useRef("");
  const [saleLabel, setSaleLabel] = useState<SaleLabelDraft>(emptySaleLabel);
  const [readingLabel, setReadingLabel] = useState(false);
  // valores que a prévia precisa enquanto a pessoa digita (os campos continuam lidos no envio)
  const [valores, setValores] = useState(VALORES_INICIAIS);
  // últimos preços de venda, por produto e canal (spec 059); uma chamada só, a troca de canal não busca de novo
  const ultimos = useApi<{ results: LastPrices }>("sales/last-prices");
  const sugestao = (l: Linha) => {
    if (!l.product_id) return { price: "", origem: "" };
    if (!ultimos.data && !ultimos.error) return { price: "", origem: "Buscando o preço da última venda…" };
    const cadastro = products.find((p) => p.id === l.product_id)?.sale_price;
    const s = sugerirPreco(l.product_id, valores.channel, ultimos.data?.results ?? null, cadastro);
    return ultimos.error
      ? { ...s, origem: `Não foi possível buscar a última venda: confira o preço. ${s.origem}` }
      : s;
  };
  const precoDe = (l: Linha) => l.manual ?? sugestao(l).price;
  const items: Draft[] = linhas.map((l) => ({ product_id: l.product_id, quantity: l.quantity, unit_price: precoDe(l) }));
  const kit = kitFor(items, products);
  const usedSupplies = editedSupplies ?? kit;
  const editSupplies = (next: SupplyDraft[]) => setEditedSupplies(next);
  // prévia do líquido e do lucro (spec 048): pedida 400 ms depois da última mudança; resposta velha é ignorada
  const completo = items.every((i) => i.product_id && i.quantity > 0 && i.unit_price !== "");
  const corpo = completo
    ? JSON.stringify({
        channel: valores.channel,
        discount: valores.discount || "0",
        platform_fee: valores.platform_fee || "0",
        shipping_cost: valores.shipping_cost || "0",
        items,
        supplies: usedSupplies.filter((u) => u.supply_id),
      })
    : null;
  const corpoEstavel = useDebounced(corpo, 400);
  const previewQuery = useLoad<SalePreview>(corpoEstavel, (signal) =>
    api<SalePreview>("sales/preview", { method: "POST", body: corpoEstavel as string, signal }),
  );
  const preview = corpoEstavel ? previewQuery.data : null;
  const avisos = (productId: string) => (preview?.warnings ?? []).filter((w) => w.product_id === productId);
  const suppliesEstimate = usedSupplies.reduce(
    (sum, u) => sum + supplyCost(u, supplies.find((s) => s.id === u.supply_id)),
    0,
  );

  function update(index: number, patch: Partial<Linha>) {
    setLinhas(linhas.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  }
  function updateSaleLabel(next: SaleLabelDraft) {
    setSaleLabel(next);
    setReference((current) => {
      if (!next.zpl && current === automaticReference.current) {
        automaticReference.current = "";
        return "";
      }
      const order = next.campos.pedido;
      if (order && (!current || current === automaticReference.current)) {
        automaticReference.current = order;
        return order;
      }
      return current;
    });
  }

  return (
    <Card className="mb-5">
      <h2>Registrar venda</h2>
      <FormErrorsProvider errors={form.errors}>
<form {...form.formProps}
        onChange={(e) => {
          const f = new FormData(e.currentTarget);
          setValores({
            channel: String(f.get("channel") ?? "direct"),
            discount: String(f.get("discount") ?? "0"),
            platform_fee: String(f.get("platform_fee") ?? "0"),
            shipping_cost: String(f.get("shipping_cost") ?? "0"),
          });
        }}
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          const data = Object.fromEntries(new FormData(e.currentTarget));
          try {
            const sale = await api<Sale>("sales", {
              method: "POST",
              body: JSON.stringify({
                ...data,
                items,
                supplies: usedSupplies.filter((u) => u.supply_id),
                idempotency_key: key,
                ...(saleLabel.zpl ? {
                  zpl: saleLabel.zpl,
                  label_filename: saleLabel.source_name,
                  label_order_id: reference.trim() || saleLabel.campos.pedido,
                } : {}),
              }),
            });
            setLinhas([novoItem()]);
            setValores(VALORES_INICIAIS);
            setEditedSupplies(null);
            setSaleLabel(emptySaleLabel());
            setReference("");
            automaticReference.current = "";
            setKey(crypto.randomUUID());
            onCreated(sale);
          } catch (err) {
            setError(reportSaleError(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <ErrorMessage message={error} />
        <div className="space-y-3">
          {items.map((item, index) => (
            <div key={index} className="grid grid-cols-2 md:grid-cols-[2fr_1fr_1fr_auto] gap-3 items-start border-b pb-4">
              <div className="col-span-2 md:col-span-1">
                <label htmlFor={`item-${index}`}>Produto</label>
                <ProductPicker
                  id={`item-${index}`}
                  required
                  products={products}
                  value={item.product_id}
                  onChange={(id) => update(index, { product_id: id, manual: null })}
                />
              </div>
              <div>
                <label htmlFor={`qty-${index}`}>Quantidade</label>
                <Input id={`qty-${index}`} data-field={`items.${index}.quantity`} type="number" min="1" step="1" required value={item.quantity}
                  onChange={(e) => update(index, { quantity: Number(e.target.value) })} />
              </div>
              <div>
                <label htmlFor={`price-${index}`}>Preço unitário (R$)</label>
                <Input id={`price-${index}`} data-field={`items.${index}.unit_price`} type="number" min="0.01" step="0.01" max={MAX_AMOUNT} required
                  aria-describedby={item.product_id ? `price-origem-${index}` : undefined}
                  value={item.unit_price} onChange={(e) => update(index, { manual: e.target.value })} />
              </div>
              <Button type="button" variant="ghost" className="col-span-2 md:col-span-1 md:mt-(--label-offset)" disabled={items.length === 1}
                onClick={() => setLinhas(linhas.filter((_, i) => i !== index))}>
                Remover
              </Button>
              {item.product_id && (
                <div className="col-span-2 md:col-span-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                  <p id={`price-origem-${index}`} aria-live="polite" className="text-sm text-muted-foreground">
                    {linhas[index].manual !== null
                      ? `Preço digitado.${sugestao(linhas[index]).price ? ` Sugestão: ${brl(sugestao(linhas[index]).price)} (${sugestao(linhas[index]).origem}).` : ""}`
                      : sugestao(linhas[index]).origem}
                  </p>
                  <ConferirPreco index={index}
                    checked={linhas[index].conferido === assinatura(linhas[index], item.unit_price)}
                    onChange={(v) => update(index, { conferido: v ? assinatura(linhas[index], item.unit_price) : null })} />
                </div>
              )}
              {avisos(item.product_id).map((w) => (
                <p key={w.code} className="col-span-2 md:col-span-4 text-sm">⚠ {warningText(w)}</p>
              ))}
            </div>
          ))}
        </div>
        <Button type="button" variant="outline" className="my-4 w-full sm:w-auto"
          onClick={() => setLinhas([...linhas, novoItem()])}>
          Adicionar item
        </Button>
        <div className="grid md:grid-cols-3 gap-4 mb-5">
          <div>
            <label htmlFor="channel">Canal de venda</label>
            <select id="channel" name="channel">
              {Object.entries(channels).map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="sold_on">Data da venda</label>
            <Input id="sold_on" name="sold_on" type="date" required max={hoje()} defaultValue={hoje()} />
          </div>
          <div>
            <label htmlFor="reference">{referenceLabel(valores.channel)}</label>
            <Input id="reference" name="reference" maxLength={100} required={isMarketplace(valores.channel)} value={reference}
              onChange={(event) => {
                automaticReference.current = "";
                setReference(event.target.value);
              }} />
          </div>
        </div>
        <div className="border rounded-md p-4 mb-5">
          <h3>Embalagens e insumos usados (opcional)</h3>
          <p className="text-sm text-muted-foreground mb-3">
            Caixa, saco, etiqueta e outros: dão baixa no saldo de insumos junto com a venda e o custo deles sai
            do lucro desta venda. A embalagem padrão dos produtos já vem preenchida; mude se usou outra. Se
            faltar saldo, a venda continua e o insumo é baixado só até onde tem.
          </p>
          {suppliesError ? (
            <p role="alert" className="text-sm text-destructive mb-3">
              Não foi possível carregar os insumos: {suppliesError}
            </p>
          ) : supplies.length === 0 ? (
            <p className="text-sm text-muted-foreground mb-3">
              Ainda não há insumos cadastrados. Cadastre em{" "}
              <Link href="/insumos" className="underline">Insumos</Link>{" "}
              (e registre uma compra para ter saldo) para usá-los aqui.
            </p>
          ) : null}
          {usedSupplies.map((u, index) => (
            <div key={index} className="grid grid-cols-2 md:grid-cols-[2fr_1fr_auto] gap-3 items-start mb-3">
              <div className="col-span-2 md:col-span-1">
                <label htmlFor={`sup-${index}`}>Insumo</label>
                <select id={`sup-${index}`} value={u.supply_id} required
                  onChange={(e) =>
                    editSupplies(usedSupplies.map((r, i) => (i === index ? { ...r, supply_id: e.target.value } : r)))
                  }>
                  <option value="">Escolha…</option>
                  {supplies
                    .filter((s) => s.id === u.supply_id || !usedSupplies.some((r) => r.supply_id === s.id))
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} — saldo {s.quantity} {s.unit}
                        {s.unit_cost != null ? ` · ${brl(s.unit_cost)} cada` : ""}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label htmlFor={`supq-${index}`}>Quantidade</label>
                <Input id={`supq-${index}`} type="number" min="1" step="1" required value={u.quantity}
                  onChange={(e) =>
                    editSupplies(usedSupplies.map((r, i) => (i === index ? { ...r, quantity: Number(e.target.value) } : r)))
                  } />
              </div>
              <Button type="button" variant="ghost" className="mt-(--label-offset)" onClick={() => editSupplies(usedSupplies.filter((_, i) => i !== index))}>
                Remover
              </Button>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="outline"
              disabled={supplies.length === 0 || usedSupplies.length >= supplies.length}
              onClick={() => editSupplies([...usedSupplies, { supply_id: "", quantity: 1 }])}>
              Adicionar insumo
            </Button>
            {editedSupplies !== null && kit.length > 0 && (
              <Button type="button" variant="ghost" onClick={() => setEditedSupplies(null)}>
                Voltar para a embalagem padrão
              </Button>
            )}
            {usedSupplies.some((u) => u.supply_id) && (
              <p className="text-sm text-muted-foreground">
                Custo estimado: <strong className="money">{brl(suppliesEstimate)}</strong> (sai do lucro)
              </p>
            )}
          </div>
        </div>
        <div className="grid md:grid-cols-3 gap-4">
          <MoneyField name="discount" label="Desconto total (R$)" />
          <MoneyField name="platform_fee" label="Taxas reais da plataforma (R$)" />
          <MoneyField name="shipping_cost" label="Frete pago pela loja (R$)" />
        </div>
        <SaleSummary preview={preview} discount={valores.discount} fee={valores.platform_fee}
          shipping={valores.shipping_cost} loading={previewQuery.loading}
          error={corpoEstavel ? previewQuery.error : ""} />
        <div className="mb-5">
          <SaleLabelEditor value={saleLabel} onChange={updateSaleLabel}
            idPrefix="new-sale-label" onBusyChange={setReadingLabel} allowPdfActions />
        </div>
        <FormActions>
          <Button disabled={busy || readingLabel}>
            {busy ? "Registrando…" : readingLabel ? "Lendo etiqueta…" : "Confirmar venda e baixar estoque"}
          </Button>
        </FormActions>
      </form>
</FormErrorsProvider>
    </Card>
  );
}
