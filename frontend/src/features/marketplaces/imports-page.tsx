"use client";
import { useState } from "react";
import Link from "next/link";
import { type Page } from "@/shared/api/types";
import { Button } from "@/shared/ui/button";
import { useApi, useLoad } from "@/shared/hooks/use-api";
import { ErrorMessage, ListSkeleton } from "@/shared/components/feedback";
import { PageHeader } from "@/shared/components/page-header";
import { allProducts } from "@/features/catalog/api";
import { ImportHistory } from "@/features/marketplaces/components/import-history";
import { ProductLinksCard } from "@/features/marketplaces/components/product-links-card";
import { RechargesCard } from "@/features/marketplaces/components/recharges-card";
import { RechargeSettings } from "@/features/marketplaces/components/recharge-settings";
import { ReconciliationCard } from "@/features/marketplaces/components/reconciliation-card";
import { UploadCard } from "@/features/marketplaces/components/upload-card";
import {
  type ChannelSettings, type ImportBatch, type ProductLink, type Recharges, type Reconciliation,
} from "@/features/marketplaces/types";

/* Importações (spec 063): enviar os arquivos, dizer o produto de cada anúncio, conferir e aplicar. Enviar só guarda; venda,
   estoque e caixa mudam quando o dono aplica. */
export default function ImportsPage() {
  const [page, setPage] = useState(1);
  const batches = useApi<Page<ImportBatch>>(`marketplace/imports?page=${page}&page_size=10`);
  const cases = useApi<Reconciliation>("marketplace/reconciliation?channel=shopee");
  const links = useApi<{ results: ProductLink[] }>("marketplace/product-links?channel=shopee");
  const settings = useApi<ChannelSettings>("marketplace/settings?channel=shopee");
  const recharges = useApi<Recharges>("marketplace/recharges?channel=shopee");
  const products = useLoad("products", allProducts);
  const reload = () => {
    batches.reload();
    cases.reload();
    links.reload();
    settings.reload();
    recharges.reload();
  };
  return (
    <>
      <PageHeader title="Importações"
        description="Envie as planilhas da Shopee, confira e aplique. Vendas, estoque e caixa só mudam quando você aplicar."
        actions={<Button asChild variant="outline"><Link href="/ads">Ver Ads e lucro</Link></Button>}
        howItWorks={<>
          <p><strong>1. Envie os arquivos.</strong> “Quais arquivos enviar e onde baixar”, logo abaixo, mostra cada um. Pode repetir
            dias: pedido já importado só é atualizado, e relatório de Ads novo substitui o anterior do mesmo mês.</p>
          <p><strong>2. Confira e aplique.</strong> Pedido novo já vem marcado para virar venda. Quando há dúvida, você escolhe.</p>
          <p><strong>3. Lance as recargas que faltam.</strong> O extrato mostra quais ainda não estão no Caixa.</p>
        </>} />
      <div className="space-y-5">
        <UploadCard onSent={reload}
          firstTime={batches.data ? batches.data.count === 0 : batches.error ? false : undefined} />
        <ErrorMessage message={[...new Set([links.error, products.error, cases.error, recharges.error])].filter(Boolean).join("\n")} />
        {links.data && products.data && (
          <ProductLinksCard links={links.data.results} products={products.data} onSaved={() => { links.reload(); cases.reload(); }} />
        )}
        {cases.data
          ? <ReconciliationCard data={cases.data} onApplied={reload} />
          : !cases.error && <ListSkeleton label="Carregando a conferência…" />}
        {recharges.data && <RechargesCard data={recharges.data} onLaunched={recharges.reload} />}
        <RechargeSettings settings={settings} onSaved={() => { settings.reload(); recharges.reload(); }} />
        <ImportHistory data={batches.data} error={batches.error} page={page} onPage={setPage} />
      </div>
    </>
  );
}
