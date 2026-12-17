"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { type Page } from "@/shared/api/types";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { useApi, useLoad } from "@/shared/hooks/use-api";
import { ErrorMessage, ListSkeleton } from "@/shared/components/feedback";
import { PageHeader } from "@/shared/components/page-header";
import { allProducts } from "@/features/catalog/api";
import { ConfirmCard } from "@/features/marketplaces/components/confirm-card";
import { ImportHistory } from "@/features/marketplaces/components/import-history";
import { ProductLinksCard } from "@/features/marketplaces/components/product-links-card";
import { RechargeSettings } from "@/features/marketplaces/components/recharge-settings";
import { ReconciliationCard } from "@/features/marketplaces/components/reconciliation-card";
import { UploadCard } from "@/features/marketplaces/components/upload-card";
import { isAutomatic } from "@/features/marketplaces/confirm";
import {
  type ChannelSettings, type ImportBatch, type PaymentRow, type Payments, type ProductLink, type Recharges, type Reconciliation,
} from "@/features/marketplaces/types";

/* Importações (specs 063 e 068): enviar, confirmar o que não tem dúvida e responder o que tem. O resto fica recolhido. Enviar só
   guarda; pedido, estoque e caixa mudam quando o dono confirma. */
export default function ImportsPage() {
  const [page, setPage] = useState(1);
  // sobe a cada Confirmar tudo: as etiquetas que ficaram sem pedido são tentadas de novo (spec 071)
  const [round, setRound] = useState(0);
  // pedidos novos com etiqueta esperando a confirmação (spec 072); nulo quando nenhuma etiqueta foi enviada
  const [queued, setQueued] = useState<string[] | null>(null);
  const labeled = useMemo(() => (queued ? new Set(queued) : null), [queued]);
  const batches = useApi<Page<ImportBatch>>(`marketplace/imports?page=${page}&page_size=10`);
  const cases = useApi<Reconciliation>("marketplace/reconciliation?channel=shopee");
  const payments = useApi<Payments>("marketplace/payments?channel=shopee");
  const links = useApi<{ results: ProductLink[] }>("marketplace/product-links?channel=shopee");
  const settings = useApi<ChannelSettings>("marketplace/settings?channel=shopee");
  const recharges = useApi<Recharges>("marketplace/recharges?channel=shopee");
  const products = useLoad("products", allProducts);
  const reload = () => [batches, cases, payments, links, settings, recharges].forEach((q) => q.reload());
  const errors = [links.error, products.error, cases.error, payments.error, recharges.error];

  // o que precisa de resposta: anúncio de pedido sem produto, pedido com dúvida e pagamento que não cabe no pedido
  const asking = (links.data?.results ?? []).filter((l) => !l.product_id && l.orders > 0);
  const others = (links.data?.results ?? []).filter((l) => !asking.includes(l));
  const doubts = (cases.data?.orders ?? []).filter((c) => !isAutomatic(c));
  const problems = payments.data?.problems ?? [];
  const waiting = asking.length + doubts.length + problems.length > 0;
  const newOrders = useMemo(
    () => (cases.data?.orders ?? []).filter((c) => c.actions.includes("create")).map((c) => c.order_id), [cases.data]);
  return (
    <>
      <PageHeader title="Importações"
        description="Envie os arquivos da Shopee e confirme o que vai mudar."
        actions={<Button asChild variant="outline"><Link href="/recebimentos">Ver Recebimentos</Link></Button>}
        howItWorks={<>
          <p><strong>1. Envie</strong> Pedidos e Balanço, cada um no seu bloco. Pode repetir dias: nada conta duas vezes.</p>
          <p><strong>2. Confirme.</strong> Pedido novo baixa o estoque, pedido pago vira recebido e recarga que falta vai para o Caixa.</p>
          <p><strong>3. Etiquetas:</strong> envie o zip da Shopee no bloco Pedidos, junto com a planilha se quiser. A etiqueta de
            pedido novo é guardada quando você confirmar.</p>
          <p><strong>4. Responda</strong> o que aparecer em “Precisa de você”. Quando não há dúvida, essa parte não aparece.</p>
        </>} />
      <div className="space-y-5">
        <UploadCard onSent={reload} round={round} newOrders={newOrders} onQueued={setQueued}
          firstTime={batches.data ? batches.data.count === 0 : batches.error ? false : undefined} />
        <ErrorMessage message={[...new Set(errors)].filter(Boolean).join("\n")} />
        {cases.data && payments.data && recharges.data
          ? <ConfirmCard orders={cases.data} payments={payments.data} recharges={recharges.data} waiting={waiting} labeled={labeled}
            onDone={() => { reload(); setRound((n) => n + 1); }} />
          : !errors.some(Boolean) && <ListSkeleton label="Conferindo…" />}
        {waiting && (
          <section aria-labelledby="precisa-de-voce" className="space-y-5">
            <h2 id="precisa-de-voce">Precisa de você</h2>
            {asking.length > 0 && products.data && (
              <ProductLinksCard links={asking} products={products.data} onSaved={() => { links.reload(); cases.reload(); }} />
            )}
            {cases.data && doubts.length > 0 && <ReconciliationCard data={{ ...cases.data, orders: doubts }} onApplied={reload} />}
            {problems.length > 0 && <PaymentProblems rows={problems} />}
          </section>
        )}
        <details>
          <summary className="cursor-pointer w-fit py-2 font-semibold font-[family-name:var(--font-display)]">
            Mais opções: produtos dos anúncios, recargas e arquivos enviados
          </summary>
          <div className="mt-3 space-y-5">
            {others.length > 0 && products.data && (
              <ProductLinksCard links={others} products={products.data} onSaved={() => { links.reload(); cases.reload(); }} />
            )}
            <RechargeSettings settings={settings} onSaved={() => { settings.reload(); recharges.reload(); }} />
            <ImportHistory data={batches.data} error={batches.error} page={page} onPage={setPage} />
          </div>
        </details>
      </div>
    </>
  );
}

/* Pagamento que não dá para aplicar sozinho: diz o motivo e leva ao pedido. */
function PaymentProblems({ rows }: { rows: PaymentRow[] }) {
  return (
    <Card>
      <h3>Pagamentos para conferir</h3>
      <ul className="item-list compacta mt-2 text-sm">
        {rows.map((r) => <li key={r.sale}><strong>{r.order_id}</strong>: {r.message}</li>)}
      </ul>
      <p className="mt-3 text-sm"><Link href="/vendas" className="underline">Abrir Pedidos</Link></p>
    </Card>
  );
}
