"use client";
import { useRef, useState } from "react";
import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import { api } from "@/shared/api/client";
import { Card } from "@/shared/ui/card";
import { FileGuide } from "@/features/marketplaces/components/file-guide";
import { batchLines } from "@/features/marketplaces/lib";
import { type ImportBatch } from "@/features/marketplaces/types";

/* Envio dos arquivos da Shopee (spec 063). Um ou vários de uma vez, um por vez para o servidor: pedidos, Dados Gerais de
   Anúncios, Dados do GMV Max da Loja, balanço e extrato de Ads. O sistema reconhece cada um pelo conteúdo, e enviar só
   guarda o que ele informa. */
type Sent = { key: string; name: string; state: "sending" | "done" | "error"; kind?: string; lines: string[] };

const ICONS = { sending: LoaderCircle, done: CircleCheck, error: CircleAlert };
const STATES = { sending: "Enviando…", done: "Recebido", error: "Recusado" };

/* O que enviar, sempre à vista (spec 068). Onde baixar cada arquivo fica no guia recolhido. */
const WHAT = [
  { name: "Pedidos", files: "1 arquivo", when: "Todo dia", use: "Os pedidos da loja, com produtos, preço e taxas. Pedido novo entra e o estoque baixa." },
  { name: "Balanço", files: "1 arquivo", when: "Todo dia", use: "O que a Shopee já pagou. Marca os pedidos como recebidos e traz as recargas de Ads." },
  { name: "Ads", files: "2 arquivos", when: "Toda semana", use: "Dados Gerais de Anúncios e GMV Max da Loja. Dizem quanto foi gasto e em qual produto." },
];

function WhatToSend() {
  return (
    <>
      <ul className="grid gap-3 md:grid-cols-3">
        {WHAT.map((w) => (
          <li key={w.name} className="rounded-md bg-muted p-3 text-sm min-w-0">
            <p className="font-semibold text-base">{w.name}</p>
            <p className="font-semibold">{w.when} · {w.files}</p>
            <p className="mt-1">{w.use}</p>
          </li>
        ))}
      </ul>
      <p className="mt-3 mb-4 text-sm text-muted-foreground max-w-[65ch]">
        <strong>Extrato de Ads, só se precisar:</strong> quando pagar recarga por Pix ou cartão, ganhar crédito grátis ou usar a recarga automática.
      </p>
    </>
  );
}

/* `firstTime`: nenhum arquivo enviado ainda; indefinido enquanto a lista carrega. */
export function UploadCard({ firstTime, onSent }: { firstTime?: boolean; onSent: () => void }) {
  const input = useRef<HTMLInputElement>(null);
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
      try {
        const batch = await api<ImportBatch>("marketplace/imports", { method: "POST", body });
        update(index, { state: "done", kind: batch.kind_label, lines: batchLines(batch) });
      } catch (err) {
        update(index, { state: "error", lines: [(err as Error).message.replace(/^Arquivo: /, "")] });
      }
    }
    setBusy(false);
    if (input.current) input.current.value = "";
    onSent();
  }

  return (
    <Card>
      <h2>Enviar arquivos</h2>
      <p className="text-sm text-muted-foreground mb-3 max-w-[65ch]">
        Envie estes arquivos da Shopee. Pode mandar todos juntos: o sistema reconhece cada um, e nada muda até você confirmar abaixo.
      </p>
      <WhatToSend />
      {firstTime !== undefined && <FileGuide startOpen={firstTime} />}
      <label htmlFor="arquivos-shopee">Arquivos</label>
      <input ref={input} id="arquivos-shopee" type="file" multiple accept=".xlsx,.csv" disabled={busy}
        aria-describedby="arquivos-shopee-ajuda"
        onChange={(e) => void send([...(e.target.files ?? [])])}
        className="block w-full rounded-md border border-dashed border-input bg-background p-4 file:mr-4 file:min-h-10 file:cursor-pointer file:rounded-md file:border-0 file:bg-primary file:px-4 file:text-sm file:font-medium file:text-primary-foreground" />
      <p id="arquivos-shopee-ajuda" className="text-sm text-muted-foreground mt-2">
        Escolha os arquivos ou solte aqui. Até 5 MB cada. Dados do comprador não são lidos nem guardados.
      </p>
      <ul className="mt-4 space-y-2" aria-live="polite">
        {sent.map((s) => {
          const Icon = ICONS[s.state];
          return (
            <li key={s.key} className={`flex gap-3 rounded-md border p-3 text-sm ${s.state === "error" ? "border-destructive" : ""}`}>
              <Icon size={18} aria-hidden
                className={`mt-0.5 shrink-0 ${s.state === "error" ? "text-destructive" : s.state === "done" ? "text-[var(--success)]" : "motion-safe:animate-spin"}`} />
              <div className="min-w-0">
                <p className="font-semibold break-words">
                  {STATES[s.state]}{s.kind ? `: ${s.kind}` : ""}
                </p>
                <p className="text-xs text-muted-foreground break-all">{s.name}</p>
                {s.lines.map((line) => <p key={line} className={s.state === "error" ? "text-destructive" : ""}>{line}</p>)}
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
