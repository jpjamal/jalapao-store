"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { plural, skuNote, skuToFix } from "@/features/marketplaces/lib";
import { type ProductLink } from "@/features/marketplaces/types";

/* O SKU que cada anúncio deve ter na Shopee, para o próximo já chegar com o produto certo (spec 064). */
export function ShopSkuList({ links }: { links: ProductLink[] }) {
  const rows = skuToFix(links);
  const right = links.filter((l) => l.sku_status === "ok").length;
  if (!rows.length && !right) return null;
  return (
    <details className="mt-4">
      <summary className="cursor-pointer w-fit py-1 font-[family-name:var(--font-display)]">
        {rows.length ? `SKU na Shopee: ${plural(rows.length, "anúncio para acertar", "anúncios para acertar")}` : "SKU na Shopee: tudo certo"}
      </summary>
      <p className="text-sm text-muted-foreground my-2 max-w-[65ch]">
        Com o SKU da loja escrito no anúncio, o sistema reconhece o produto sozinho. Na Shopee, abra Meus Produtos → Editar →
        Informações de Vendas e cole no campo SKU. Anúncio com variação tem um SKU para cada uma. O “x2” no fim quer dizer que
        saem 2 peças por item.
        {right > 0 && ` ${plural(right, "já está certo", "já estão certos")}.`}
      </p>
      <ul className="divide-y divide-separator rounded-md border border-separator text-sm">
        {rows.map((l) => (
          <li key={`${l.listing_id}|${l.variation}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 p-3">
            <div className="min-w-0 basis-72 grow">
              <p className="break-words">{l.title}</p>
              <p className="text-muted-foreground">{[l.variation && `Variação ${l.variation}`, l.product_name].filter(Boolean).join(" · ")}</p>
              <p className={l.sku_status === "other_product" ? "text-destructive" : "text-muted-foreground"}>{skuNote(l)}</p>
            </div>
            <CopySku code={l.shop_sku} />
          </li>
        ))}
      </ul>
    </details>
  );
}

function CopySku({ code }: { code: string }) {
  const [state, setState] = useState<"" | "copied" | "failed">("");
  return (
    <div>
      <div className="flex items-center gap-2">
        <code className="select-all break-all">{code}</code>
        <Button variant="outline" aria-label={`Copiar ${code}`}
          onClick={async () => {
            try { await navigator.clipboard.writeText(code); setState("copied"); }
            catch { setState("failed"); }
          }}>
          {state === "copied" ? <Check aria-hidden size={16} /> : <Copy aria-hidden size={16} />}
          {state === "copied" ? "Copiado" : "Copiar"}
        </Button>
      </div>
      <p role="status" className={state === "failed" ? "text-muted-foreground mt-1" : "sr-only"}>
        {state === "copied" ? "SKU copiado" : state === "failed" ? "Não deu para copiar. Toque no código e copie." : ""}
      </p>
    </div>
  );
}
