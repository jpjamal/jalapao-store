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
      <p className="text-sm text-muted-foreground mb-4 max-w-[65ch]">
        <strong>No dia a dia:</strong> Pedidos e Balanço. <strong>Uma vez por semana:</strong> os dois relatórios de Ads. Pode enviar todos
        juntos. Nada muda até você confirmar abaixo.
      </p>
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
