"use client";
import { useState } from "react";
import { api } from "@/shared/api/client";
import { Card } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { ErrorMessage } from "@/shared/components/feedback";
import { ProductPicker } from "@/features/catalog/components/product-picker";
import { type Product } from "@/features/catalog/types";
import { ShopSkuList } from "@/features/marketplaces/components/shop-sku-list";
import { plural, suggestionNote } from "@/features/marketplaces/lib";
import { type ProductLink } from "@/features/marketplaces/types";

const keyOf = (l: ProductLink) => `${l.listing_id}|${l.variation}`;

/* Qual produto da loja sai do estoque em cada anúncio e variação (spec 063). O que o sistema não soube pelas vendas já
   feitas fica à vista; o resto, recolhido, para corrigir quando precisar. */
export function ProductLinksCard({ links, products, onSaved }: {
  links: ProductLink[]; products: Product[]; onSaved: () => void;
}) {
  const missing = links.filter((l) => !l.product_id);
  const known = links.filter((l) => l.product_id);
  if (!links.length) return null;
  return (
    <Card>
      <h2>Produtos dos anúncios</h2>
      {missing.length ? (
        <>
          <p className="text-sm text-muted-foreground mb-4 max-w-[65ch]">
            O sistema não reconheceu estes anúncios. Escolha o produto uma vez, e os próximos pedidos já vêm certos. Em “Unidades
            por item”, diga quantas peças saem do estoque a cada item vendido (kit com 2: escreva 2).
          </p>
          <ul className="space-y-3">
            {missing.map((l) => <LinkRow key={keyOf(l)} link={l} products={products} onSaved={onSaved} />)}
          </ul>
        </>
      ) : <p className="text-sm">Todos os anúncios dos pedidos já têm produto.</p>}
      {known.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer w-fit py-1 font-[family-name:var(--font-display)]">
            Ver {plural(known.length, "anúncio já definido", "anúncios já definidos")}
          </summary>
          <p className="text-sm text-muted-foreground my-2">
            Trocar o produto aqui vale para os próximos pedidos. Pedido que já entrou na sua loja não muda.
          </p>
          <ul className="space-y-3">
            {known.map((l) => <LinkRow key={keyOf(l)} link={l} products={products} onSaved={onSaved} />)}
          </ul>
        </details>
      )}
      <ShopSkuList links={links} />
    </Card>
  );
}

function LinkRow({ link, products, onSaved }: { link: ProductLink; products: Product[]; onSaved: () => void }) {
  const [product, setProduct] = useState(link.product_id ?? link.suggestion_id ?? "");
  const [units, setUnits] = useState(String(link.units || 1));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const id = `link-${keyOf(link).replace(/\W/g, "-")}`;
  const changed = product !== (link.product_id ?? "") || units !== String(link.units || 1);
  return (
    <li className="rounded-md border border-separator p-3">
      <form className="grid gap-3 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.4fr)_8rem_auto] md:items-end"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true); setError("");
          try {
            await api("marketplace/product-links", {
              method: "PUT",
              body: JSON.stringify({ listing: link.listing_id, variation: link.variation, product, units }),
            });
            onSaved();
          } catch (err) { setError((err as Error).message); }
          finally { setBusy(false); }
        }}>
        <div className="min-w-0 text-sm">
          <p className="break-words">{link.title}</p>
          <p className="text-muted-foreground">
            {[link.variation && `Variação ${link.variation}`,
              !link.product_id && (link.orders ? plural(link.orders, "pedido para conferir", "pedidos para conferir") : "Só gasto de Ads, sem pedido"),
              !link.product_id && link.channel_sku && link.suggested_by !== "sku" && `SKU “${link.channel_sku}” não é de produto ativo da loja`,
            ].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div>
          <label htmlFor={id}>Produto da loja</label>
          <ProductPicker id={id} required products={products} value={product} onChange={setProduct} />
          {!link.product_id && link.suggestion_id === product && product && (
            <p className="text-sm text-muted-foreground mt-1">{suggestionNote(link)}</p>
          )}
        </div>
        <div>
          <label htmlFor={`${id}-un`}>Unidades por item</label>
          <Input id={`${id}-un`} type="number" min="1" max="1000" step="1" required value={units}
            onChange={(e) => setUnits(e.target.value)} />
        </div>
        <Button variant="outline" disabled={busy || !changed}>{busy ? "Salvando…" : "Salvar"}</Button>
      </form>
      <ErrorMessage message={error} />
    </li>
  );
}
