"use client";
import { useRef, useState } from "react";
import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import { api } from "@/shared/api/client";
import { useApi } from "@/shared/hooks/use-api";
import { Card } from "@/shared/ui/card";
import { FileGuide } from "@/features/marketplaces/components/file-guide";
import { LabelsBatch } from "@/features/marketplaces/components/labels-batch";
import { batchLines, lastSent } from "@/features/marketplaces/lib";
import { type ImportBatch, type LastImports } from "@/features/marketplaces/types";

/* Envio dos arquivos da Shopee (specs 063 e 071): um bloco por tipo, com a data do último envio, e a área geral para mandar
   tudo de uma vez. O sistema reconhece cada arquivo pelo conteúdo; o bloco recusa o que não é dele. Enviar só guarda. */
type Sent = { key: string; name: string; state: "sending" | "done" | "error"; kind?: string; lines: string[] };

const ICONS = { sending: LoaderCircle, done: CircleCheck, error: CircleAlert };
const STATES = { sending: "Enviando…", done: "Recebido", error: "Recusado" };

function useSender(expect: string, onSent: () => void) {
  const [sent, setSent] = useState<Sent[]>([]);
  const [busy, setBusy] = useState(false);
  async function send(files: File[]) {
    if (!files.length) return;
    setBusy(true);
    setSent(files.map((f) => ({ key: crypto.randomUUID(), name: f.name, state: "sending", lines: [] })));
    const update = (index: number, patch: Partial<Sent>) =>
      setSent((all) => all.map((s, i) => (i === index ? { ...s, ...patch } : s)));
    for (const [index, file] of files.entries()) {
      const body = new FormData();
      body.append("file", file);
      if (expect) body.append("expect", expect);
      try {
        const batch = await api<ImportBatch>("marketplace/imports", { method: "POST", body });
        update(index, { state: "done", kind: batch.kind_label, lines: batchLines(batch) });
      } catch (err) {
        update(index, { state: "error", lines: [(err as Error).message.replace(/^Arquivo: /, "")] });
      }
    }
    setBusy(false);
    onSent();
  }
  return { sent, busy, send };
}

function SentList({ sent }: { sent: Sent[] }) {
  return (
    <ul className="mt-3 space-y-2" aria-live="polite">
      {sent.map((s) => {
        const Icon = ICONS[s.state];
        return (
          <li key={s.key} className={`flex gap-3 rounded-md border p-3 text-sm ${s.state === "error" ? "border-destructive" : "border-separator"}`}>
            <Icon size={18} aria-hidden
              className={`mt-0.5 shrink-0 ${s.state === "error" ? "text-destructive" : s.state === "done" ? "text-[var(--success)]" : "motion-safe:animate-spin"}`} />
            <div className="min-w-0">
              <p className="font-semibold break-words">{STATES[s.state]}{s.kind ? `: ${s.kind}` : ""}</p>
              <p className="text-xs text-muted-foreground break-all">{s.name}</p>
              {s.lines.map((line) => <p key={line} className={s.state === "error" ? "text-destructive" : ""}>{line}</p>)}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

const FILE_INPUT = "block w-full rounded-md border border-dashed border-input bg-background p-3 text-sm file:mr-3 file:min-h-10 file:cursor-pointer file:rounded-md file:border-0 file:bg-primary file:px-3 file:text-sm file:font-medium file:text-primary-foreground";

function FileInput({ id, label, help, onFiles, busy }: {
  id: string; label: string; help: string; onFiles: (files: File[]) => void; busy: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <label htmlFor={id} className="font-semibold">{label}</label>
      <p id={`${id}-ajuda`} className="text-sm text-muted-foreground mb-2">{help}</p>
      <input ref={input} id={id} type="file" multiple accept=".xlsx,.csv" disabled={busy} aria-describedby={`${id}-ajuda`}
        className={FILE_INPUT}
        onChange={(e) => { onFiles([...(e.target.files ?? [])]); if (input.current) input.current.value = ""; }} />
    </>
  );
}

type BlockProps = {
  title: string; when: string; use: string; expect: string; last: string; onSent: () => void;
  input: { label: string; help: string }; children?: React.ReactNode;
};

function Block({ title, when, use, expect, last, onSent, input, children }: BlockProps) {
  const id = `bloco-${expect.split(",")[0]}`;
  const { sent, busy, send } = useSender(expect, onSent);
  return (
    <section aria-labelledby={`${id}-titulo`} className="rounded-md border p-4 min-w-0">
      <h3 id={`${id}-titulo`} className="text-lg font-semibold">{title}</h3>
      <p className="text-sm font-semibold">{when}</p>
      <p className="text-sm text-muted-foreground">{last}</p>
      <p className="text-sm mt-1 mb-3">{use}</p>
      <FileInput id={id} label={input.label} help={input.help} busy={busy} onFiles={(files) => void send(files)} />
      <SentList sent={sent} />
      {children}
    </section>
  );
}

/* `firstTime`: nenhum arquivo enviado ainda; indefinido enquanto a lista carrega. `round` sobe a cada Confirmar tudo. */
export function UploadCard({ firstTime, onSent, round, newOrders, onQueued }: {
  firstTime?: boolean; onSent: () => void; round: number; newOrders: string[]; onQueued: (orders: string[] | null) => void;
}) {
  const last = useApi<LastImports>("marketplace/imports/last");
  const sentNow = () => { last.reload(); onSent(); };
  const all = useSender("", sentNow);
  const when = (kinds: (keyof LastImports)[]) => lastSent(last.data, kinds);
  return (
    <Card>
      <h2>Enviar arquivos</h2>
      <p className="text-sm text-muted-foreground mb-3 max-w-[65ch]">
        Cada bloco recebe um tipo de arquivo da Shopee. Nada muda até você confirmar abaixo.
      </p>
      {firstTime !== undefined && <FileGuide startOpen={firstTime} />}
      <div className="grid gap-4 lg:grid-cols-3">
        <Block title="Pedidos" when="Todo dia" expect="orders" last={when(["orders"])} onSent={sentNow}
          use="Pedido novo entra e o estoque baixa. Depois de confirmar, envie as etiquetas aqui embaixo."
          input={{ label: "Planilha de pedidos", help: "Começa com “Order.all” (.xlsx)." }}>
          <LabelsBatch round={round} newOrders={newOrders} onQueued={onQueued} />
        </Block>
        <Block title="Balanço" when="Todo dia" expect="balance" last={when(["balance"])} onSent={sentNow}
          use="O que a Shopee já pagou. Marca os pedidos como recebidos e traz as recargas de Ads."
          input={{ label: "Arquivo do balanço", help: "Começa com “my_balance_transaction_report” (.xlsx)." }} />
        <Block title="Ads" when="Toda semana · 2 arquivos" expect="general,detailed,statement"
          last={when(["general", "detailed"])} onSent={sentNow}
          use="Dados Gerais de Anúncios e GMV Max da Loja: quanto foi gasto e em qual produto."
          input={{ label: "Relatórios de Ads", help: "Os dois .csv. O extrato de Ads só se pagar recarga por Pix ou cartão, ganhar crédito grátis ou usar a recarga automática." }} />
      </div>
      <details className="mt-4 rounded-md border p-4">
        <summary className="cursor-pointer w-fit py-1 font-semibold">Enviar tudo de uma vez</summary>
        <div className="mt-3">
          <FileInput id="arquivos-shopee" label="Arquivos" busy={all.busy} onFiles={(files) => void all.send(files)}
            help="Escolha ou solte todos os arquivos juntos: o sistema reconhece cada um. Até 5 MB cada. Dados do comprador não são lidos nem guardados." />
          <SentList sent={all.sent} />
        </div>
      </details>
    </Card>
  );
}
