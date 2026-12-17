"use client";
import { useState } from "react";
import Link from "next/link";
import { api } from "@/shared/api/client";
import { brl } from "@/shared/lib/format";
import { Card } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { ConfirmDialog } from "@/shared/components/confirm-dialog";
import { ErrorMessage } from "@/shared/components/feedback";
import {
  actionLabel, choiceOf, chunks, dia, effects, plural, SITUATIONS, sumResults, toApply, type Choices,
} from "@/features/marketplaces/lib";
import { type Action, type ApplyResult, type Case, type Reconciliation } from "@/features/marketplaces/types";

/* Conferência dos pedidos importados (spec 063): um grupo por situação, com a ação já marcada quando não há dúvida. Nada
   muda até aplicar. O servidor confere cada pedido de novo, e o que falhar volta na lista com o motivo. */
export function ReconciliationCard({ data, onApplied }: { data: Reconciliation; onApplied: () => void }) {
  const [choices, setChoices] = useState<Choices>({});
  const [confirming, setConfirming] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<ApplyResult | null>(null);
  const [error, setError] = useState("");
  const orders = data.orders;
  const selected = toApply(orders, choices);
  const set = (cases: Case[], action: Action | "") =>
    setChoices((all) => ({ ...all, ...Object.fromEntries(cases.map((c) => [c.id, action])) }));
  const quiet = [
    data.checked ? plural(data.checked, "pedido já conferido", "pedidos já conferidos") : "",
    data.unpaid ? `${data.unpaid} aguardando pagamento` : "",
    data.cancelled ? plural(data.cancelled, "cancelado na Shopee", "cancelados na Shopee") : "",
    data.returned ? plural(data.returned, "devolvido na Shopee", "devolvidos na Shopee") : "",
  ].filter(Boolean).join(", ");

  async function apply() {
    setError(""); setResult(null);
    let total: ApplyResult = { applied: 0, failed: [] };
    let done = 0;
    setProgress({ done, total: selected.length });
    try {
      for (const part of chunks(selected)) {
        total = sumResults(total, await api<ApplyResult>("marketplace/reconciliation/apply", {
          method: "POST", body: JSON.stringify({ channel: "shopee", orders: part }),
        }));
        done += part.length;
        setProgress({ done, total: selected.length });
      }
      setConfirming(false);
    } catch (err) {
      setError(`${(err as Error).message}${done ? `\n${plural(done, "pedido já foi enviado", "pedidos já foram enviados")} antes deste erro. Aplicar de novo não repete nada.` : ""}`);
    } finally {
      setProgress(null);
      if (total.applied || total.failed.length) {
        setResult(total);
        // o que o dono desmarcou continua desmarcado
        setChoices((now) => Object.fromEntries(Object.entries(now).filter(([, action]) => action === "")));
        onApplied();
      }
    }
  }

  return (
    <Card>
      <h3>Pedidos com dúvida</h3>
      <p className="text-sm text-muted-foreground mb-4">
        {orders.length
          ? `${plural(orders.length, "pedido para conferir", "pedidos para conferir")}. O que está marcado só vale quando você aplicar.`
          : "Nenhum pedido para conferir."}
        {quiet && ` Sem nada a fazer: ${quiet}.`}
      </p>
      {result && (
        <div role="status" className="rounded-md border border-[var(--success)] p-3 mb-4 text-sm">
          <p className="font-semibold">
            {plural(result.applied, "pedido aplicado", "pedidos aplicados")}
            {result.failed.length ? `, ${result.failed.length} com problema` : ""}.
          </p>
          {result.failed.map((f) => <p key={f.order_id}>Pedido {f.order_id}: {f.message}</p>)}
        </div>
      )}
      {!confirming && <ErrorMessage message={error} />}
      <div className="space-y-6">
        {SITUATIONS.map(({ key, title, help }) => {
          const cases = orders.filter((c) => c.situation === key);
          return cases.length ? (
            <Group key={key} title={title} help={help} cases={cases} choices={choices} onChoose={set}
              collapsed={key === "matched" && cases.length > 5} />
          ) : null;
        })}
      </div>
      {orders.length > 0 && (
        <div className="sticky bottom-0 z-10 -mx-4 sm:-mx-6 mt-5 border-t bg-card px-4 sm:px-6 py-3 flex flex-wrap items-center gap-3">
          <Button disabled={!selected.length} onClick={() => { setError(""); setConfirming(true); }}>
            Aplicar {plural(selected.length, "pedido", "pedidos")}
          </Button>
          {orders.length > selected.length && (
            <span className="text-sm text-muted-foreground">
              {orders.length - selected.length === 1 ? "1 fica" : `${orders.length - selected.length} ficam`} para depois
            </span>
          )}
        </div>
      )}
      <ConfirmDialog open={confirming} title={`Aplicar ${plural(selected.length, "pedido", "pedidos")}?`}
        confirmLabel="Aplicar" busy={!!progress}
        error={error} onConfirm={() => void apply()} onCancel={() => setConfirming(false)}>
        <ul className="list-disc pl-5 space-y-1">
          {effects(orders, choices).map((line) => <li key={line}>{line}</li>)}
        </ul>
        {progress && (
          <p role="status" className="mt-3">Aplicando {progress.done} de {progress.total}. Não feche a tela.</p>
        )}
      </ConfirmDialog>
    </Card>
  );
}

function Group({ title, help, cases, choices, collapsed, onChoose }: {
  title: string; help: string; cases: Case[]; choices: Choices; collapsed: boolean;
  onChoose: (cases: Case[], action: Action | "") => void;
}) {
  const open = cases.filter((c) => c.actions.length);
  const hinted = open.filter((c) => c.hint);
  const rest = open.filter((c) => !c.hint);
  // escolher de uma vez: os que têm sugestão ficam no botão deles, e estas ações valem para os outros
  const shared = rest.length > 1 ? rest[0].actions.filter((a) => rest.every((c) => c.actions.includes(a))) : [];
  const marked = open.filter((c) => choiceOf(choices, c)).length;
  const list = <CaseList cases={cases} choices={choices} onChoose={onChoose} />;
  return (
    <section aria-label={title}>
      <div className="flex flex-wrap items-center gap-2">
        <h3>{title}</h3>
        <Badge>{cases.length}</Badge>
        {open.length > 0 && <span className="text-sm text-muted-foreground">{marked} de {open.length} com escolha</span>}
      </div>
      <p className="text-sm text-muted-foreground max-w-[65ch]">{help}</p>
      {open.length > 1 && (
        <div className="flex flex-wrap gap-2 my-3" role="group" aria-label={`Escolher para todos: ${title}`}>
          {hinted.length > 0 && (
            <Button size="sm" variant="outline" onClick={() => hinted.forEach((c) => onChoose([c], c.hint as Action))}>
              Marcar {hinted.length} com cara de recarga de Ads
            </Button>
          )}
          {shared.map((action) => (
            <Button key={action} size="sm" variant="outline" className="h-auto min-h-10 sm:min-h-8 whitespace-normal text-left"
              onClick={() => onChoose(rest, action)}>
              {hinted.length ? `Os outros ${rest.length}` : "Todos"}: {actionLabel(rest[0], action)}
            </Button>
          ))}
          {marked > 0 && <Button size="sm" variant="ghost" onClick={() => onChoose(open, "")}>Nenhum</Button>}
        </div>
      )}
      {collapsed ? (
        <details>
          <summary className="cursor-pointer w-fit py-1 text-sm">Ver os {cases.length} pedidos</summary>
          {list}
        </details>
      ) : <div className="mt-2">{list}</div>}
    </section>
  );
}

/* Um pedido por linha, que quebra conforme a largura: numa tabela, em tela média, a escolha ficava fora da vista. */
function CaseList({ cases, choices, onChoose }: {
  cases: Case[]; choices: Choices; onChoose: (cases: Case[], action: Action | "") => void;
}) {
  return (
    <ul className="divide-y divide-separator border-y border-separator">
      {cases.map((c) => (
        <li key={c.id} className="flex flex-wrap items-start gap-x-6 gap-y-3 py-3">
          <CaseItems c={c} />
          <dl className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
            <Amount label="Preço cheio" value={brl(c.gross)}>
              Taxas {brl(c.fees)}
              {Number(c.seller_discount) > 0 && <><br />Desconto {brl(c.seller_discount)}</>}
              {Number(c.return_shipping) > 0 && <><br />Frete de devolução {brl(c.return_shipping)}</>}
            </Amount>
            <Amount label="Líquido da planilha" value={brl(c.net)} />
            {c.sale && <CaseSale c={c} sale={c.sale} />}
          </dl>
          <CaseChoice c={c} value={choiceOf(choices, c)} onChange={(a) => onChoose([c], a)} />
        </li>
      ))}
    </ul>
  );
}

function Amount({ label, value, children }: { label: string; value: string; children?: React.ReactNode }) {
  return (
    <div className="w-[8.5rem]">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd>
        <span className="money text-base">{value}</span>
        {children && <span className="block text-muted-foreground">{children}</span>}
      </dd>
    </div>
  );
}

function CaseItems({ c }: { c: Case }) {
  return (
    <div className="min-w-0 basis-full md:basis-64 grow">
      <p>
        <span className="font-semibold">{c.order_id}</span>{" "}
        <span className="text-sm text-muted-foreground font-normal">{dia(c.ordered_on)} · {c.status_label}</span>
      </p>
      {c.products.length
        ? c.products.map((p) => <p key={p.name} className="text-sm">{p.units}× {p.name}</p>)
        : c.lines.map((l, i) => (
          <p key={i} className="text-sm">{l.quantity}× {l.title}{l.variation ? ` (${l.variation})` : ""}</p>
        ))}
      {c.message && <p className="text-sm text-muted-foreground mt-1">{c.message}</p>}
      {c.unusual && (
        <p className="text-sm mt-1">
          <strong>Confira com o extrato:</strong> este pedido tem desconto da loja, taxa de transação ou frete de devolução.
        </p>
      )}
    </div>
  );
}

function CaseSale({ c, sale }: { c: Case; sale: NonNullable<Case["sale"]> }) {
  const difference = Number(c.difference);
  return (
    <Amount label="Líquido na sua loja" value={brl(sale.net)}>
      {Math.abs(difference) >= 0.02 && (
        <><strong className="text-foreground">{brl(Math.abs(difference))} {difference > 0 ? "a menos" : "a mais"}</strong><br /></>
      )}
      {/* o número só interessa quando não é o do pedido */}
      {sale.reference !== c.order_id && <>{sale.reference || "Sem número"}<br /></>}
      {dia(sale.sold_on)}, {sale.received ? "recebido" : "a receber"}
    </Amount>
  );
}

function CaseChoice({ c, value, onChange }: { c: Case; value: Action | ""; onChange: (action: Action | "") => void }) {
  if (!c.actions.length) {
    const to = c.situation === "no_stock" ? ["/entradas", "Abrir Compras"] : c.situation === "unmapped" ? null : ["/vendas", "Abrir Pedidos"];
    return (
      <p className="w-full sm:w-60 text-sm">
        {to ? <Link href={to[0]} className="underline">{to[1]}</Link> : "Escolha o produto acima"}
      </p>
    );
  }
  if (c.actions.length === 1) {
    const [action] = c.actions;
    return (
      // o `label` global é bloco; a linha flexível fica num elemento de dentro
      <label className="w-full sm:w-60 cursor-pointer text-sm">
        <span className="flex items-center gap-2 min-h-11 sm:min-h-8">
          <input type="checkbox" checked={value === action} onChange={(e) => onChange(e.target.checked ? action : "")} />
          <span>{actionLabel(c, action)}<span className="sr-only"> do pedido {c.order_id}</span></span>
        </span>
      </label>
    );
  }
  return (
    <div className="w-full sm:w-60">
      <select aria-label={`O que fazer com o pedido ${c.order_id}`} value={value}
        onChange={(e) => onChange(e.target.value as Action | "")}>
        <option value="">Decidir depois</option>
        {c.actions.map((a) => <option key={a} value={a}>{actionLabel(c, a)}</option>)}
      </select>
      {c.hint && <p className="text-sm text-muted-foreground mt-1">A diferença tem cara de recarga de Ads.</p>}
    </div>
  );
}
