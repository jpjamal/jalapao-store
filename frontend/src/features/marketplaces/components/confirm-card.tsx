"use client";
import { useState } from "react";
import { api } from "@/shared/api/client";
import { Card } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/components/confirm-dialog";
import { ErrorMessage } from "@/shared/components/feedback";
import { cashChange, cashText, countOf, groupsOf, isAutomatic, unknownText, type Group } from "@/features/marketplaces/confirm";
import { chunks, dia, plural, sumResults, toApply } from "@/features/marketplaces/lib";
import {
  type ApplyResult, type PaymentRow, type Payments, type Recharges, type Reconciliation,
} from "@/features/marketplaces/types";

const PAYMENT_CHUNK = 50;
const rowsOf = (p: Payments) => [...p.receive, ...p.fix, ...p.reopen];

/* O que vai mudar, com um botão só (spec 068). Ordem: pedidos, pagamentos, recargas. O servidor confere cada item de novo e
   não repete o que já foi feito, então um erro no meio se resolve confirmando outra vez. */
export function ConfirmCard({ orders, payments, recharges, waiting, onDone, labeled = null }: {
  orders: Reconciliation; payments: Payments; recharges: Recharges; waiting: boolean; onDone: () => void;
  labeled?: Set<string> | null;
}) {
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [step, setStep] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<ApplyResult | null>(null);
  const groups = groupsOf(orders.orders, payments, recharges, labeled);
  const count = countOf(groups, skipped);
  const note = unknownText(payments);
  const toggle = (ids: string[], on: boolean) => setSkipped((all) => {
    const next = new Set(all);
    ids.forEach((id) => (on ? next.delete(id) : next.add(id)));
    return next;
  });
  const post = <T,>(path: string, body: object) =>
    api<T>(path, { method: "POST", body: JSON.stringify({ channel: "shopee", ...body }) });

  async function confirm() {
    setError(""); setResult(null);
    let total: ApplyResult = { applied: 0, failed: [] };
    try {
      setStep("Pedidos…");
      const chosen = toApply(orders.orders.filter((c) => isAutomatic(c) && !skipped.has(c.id)), {});
      for (const part of chunks(chosen))
        total = sumResults(total, await post<ApplyResult>("marketplace/reconciliation/apply", { orders: part }));
      setStep("Pagamentos…");
      // pedido que acabou de entrar pode já estar pago: lê de novo
      const now = chosen.length ? await api<Payments>("marketplace/payments?channel=shopee") : payments;
      const shown = new Set(rowsOf(payments).map((r) => r.sale));
      const rows = rowsOf(now).filter((r: PaymentRow) => !skipped.has(r.sale) && (shown.has(r.sale) || r.action === "receive"));
      for (const part of chunks(rows, PAYMENT_CHUNK))
        total = sumResults(total, await post<ApplyResult>("marketplace/payments", {
          payments: part.map((r) => ({ sale: r.sale, action: r.action })),
        }));
      setStep("Recargas…");
      const missing = recharges.configured ? recharges.missing.filter((r) => !skipped.has(r.id)) : [];
      if (missing.length) {
        const { created } = await post<{ created: number }>("marketplace/recharges", { recharges: missing.map((r) => r.id) });
        total = { ...total, applied: total.applied + created };
      }
      setConfirming(false);
    } catch (err) {
      setError(`${(err as Error).message}\nO que já foi feito está salvo. Confirmar de novo não repete nada.`);
    } finally {
      setStep("");
      if (total.applied || total.failed.length) { setResult(total); onDone(); }
    }
  }

  return (
    <Card>
      <h2>O que vai mudar</h2>
      {result && (
        <div role="status" className="rounded-md border border-[var(--success)] p-3 mb-4 text-sm">
          <p className="font-semibold">
            Pronto: {plural(result.applied, "mudança feita", "mudanças feitas")}{result.failed.length ? `, ${result.failed.length} com problema` : ""}.
          </p>
          {result.failed.map((f) => <p key={f.order_id}>Pedido {f.order_id}: {f.message}</p>)}
        </div>
      )}
      {!confirming && <ErrorMessage message={error} />}
      {groups.length ? (
        <>
          <p className="text-sm text-muted-foreground mb-3">Nada muda até você confirmar. Abra um grupo para ver ou desmarcar.</p>
          <ul className="divide-y divide-separator border-y border-separator">
            {groups.map((g) => <GroupRow key={g.key} group={g} skipped={skipped} onToggle={toggle} />)}
          </ul>
          <p className="my-4 text-sm">{cashText(cashChange(groups, skipped))}</p>
          <Button disabled={!count} onClick={() => { setError(""); setConfirming(true); }}>Confirmar tudo ({count})</Button>
        </>
      ) : (
        <p className="text-sm">{waiting ? "Fora o que precisa de você, abaixo, está tudo em dia." : "Tudo em dia."}</p>
      )}
      <p className="mt-4 text-sm text-muted-foreground max-w-[65ch]">
        {payments.until
          ? `Pagamentos conferidos até ${dia(payments.until)}. ${note}`
          : "Envie o Balanço da Shopee para o sistema marcar os pedidos pagos."}
      </p>
      <ConfirmDialog open={confirming} title={`Confirmar ${plural(count, "mudança", "mudanças")}?`} confirmLabel="Confirmar tudo"
        busy={!!step} error={error} onConfirm={() => void confirm()} onCancel={() => setConfirming(false)}>
        <ul className="list-disc pl-5 space-y-1">
          {groups.map((g) => ({ g, n: countOf([g], skipped) })).filter((x) => x.n).map(({ g, n }) => (
            <li key={g.key}>{g.title}: {n}</li>
          ))}
        </ul>
        <p className="mt-3">{cashText(cashChange(groups, skipped))}</p>
        {payments.unknown.some((r) => r.reason === "pending") && <p className="mt-2">Pedido novo que já foi pago entra como recebido.</p>}
        {step && <p role="status" className="mt-3">{step} Não feche a tela.</p>}
      </ConfirmDialog>
    </Card>
  );
}

function GroupRow({ group, skipped, onToggle }: {
  group: Group; skipped: Set<string>; onToggle: (ids: string[], on: boolean) => void;
}) {
  const ids = group.lines.map((l) => l.id);
  const marked = ids.filter((id) => !skipped.has(id)).length;
  return (
    <li className="py-3">
      {/* o `label` global é bloco; a linha flexível fica num elemento de dentro */}
      <label className="w-fit cursor-pointer">
        <span className="flex min-h-11 sm:min-h-8 items-center gap-3">
          <input type="checkbox" checked={marked > 0} onChange={(e) => onToggle(ids, e.target.checked)} />
          <span className="font-semibold">{group.title}: {marked === ids.length ? marked : `${marked} de ${ids.length}`}</span>
        </span>
      </label>
      <p className="text-sm text-muted-foreground max-w-[65ch]">{group.help}</p>
      <details className="mt-1 text-sm">
        <summary className="cursor-pointer w-fit py-1">Ver lista<span className="sr-only">: {group.title}</span></summary>
        <ul className="mt-1 space-y-1">
          {group.lines.map((l) => (
            <li key={l.id}>
              <label className="cursor-pointer font-normal">
                <span className="flex items-start gap-3 py-1">
                  <input type="checkbox" className="mt-0.5 shrink-0" checked={!skipped.has(l.id)} onChange={(e) => onToggle([l.id], e.target.checked)} />
                  <span className="min-w-0"><strong>{l.title}</strong> · {l.detail}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </details>
    </li>
  );
}
