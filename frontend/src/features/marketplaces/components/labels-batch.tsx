"use client";
import { useEffect, useRef, useState } from "react";
import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import { api } from "@/shared/api/client";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { camposVazios } from "@/features/tools/lib/etiquetas";
import { abrirPdfVenda, lerZplVenda } from "@/features/sales/label";
import { readZip, splitLabels } from "@/features/marketplaces/labels";

/* Etiquetas em lote (spec 071): cada etiqueta do arquivo vai para o pedido com o número lido nela. O servidor só guarda com
   o número de um único pedido; o resto fica aqui para o dono dizer qual é. */
type State = "waiting" | "reading" | "saved" | "had" | "pending";
type Row = { key: string; file: string; index: number; zpl: string; order: string; state: State; message: string };
type Attach = { status: "saved" | "has_label" | "not_found" | "ambiguous"; reference: string | null };

const NOT_FOUND = "Nenhum pedido da loja com este número. Confirme os pedidos acima ou digite o número certo.";
const AMBIGUOUS = "Mais de um pedido com este número. Corrija em Pedidos.";

async function attach(row: Row, order: string): Promise<Pick<Row, "state" | "message" | "order">> {
  const result = await api<Attach>("sales/attach-label", {
    method: "POST",
    body: JSON.stringify({ order_id: order, zpl: row.zpl, source_name: row.file }),
  });
  if (result.status === "saved") return { state: "saved", message: "Guardada no pedido.", order };
  if (result.status === "has_label") return { state: "had", message: "O pedido já tinha etiqueta; ficou a de antes.", order };
  return { state: "pending", message: result.status === "ambiguous" ? AMBIGUOUS : NOT_FOUND, order };
}

const ICON = { waiting: LoaderCircle, reading: LoaderCircle, saved: CircleCheck, had: CircleCheck, pending: CircleAlert };

export function LabelsBatch({ round }: { round: number }) {
  const input = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const update = (key: string, patch: Partial<Row>) =>
    setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  async function send(files: File[]) {
    if (!files.length) return;
    setBusy(true);
    setError("");
    try {
      const texts = [];
      for (const file of files) {
        if (/\.zip$/i.test(file.name)) texts.push(...(await readZip(await file.arrayBuffer())));
        else texts.push({ name: file.name, text: await file.text() });
      }
      const found: Row[] = texts.flatMap((t) => splitLabels(t.text).map((zpl, index) => ({
        key: crypto.randomUUID(), file: t.name, index, zpl, order: "", state: "waiting" as State, message: "",
      })));
      if (!found.length) throw new Error("Nenhuma etiqueta no arquivo. Envie o zip ou o .txt de etiquetas térmicas.");
      setRows(found);
      // uma por vez: o desenho da etiqueta tem limite de pedidos por segundo
      for (const row of found) {
        update(row.key, { state: "reading", message: "Lendo o número do pedido…" });
        try {
          const order = (await lerZplVenda(row.zpl)).pedido;
          if (!order) update(row.key, { state: "pending", message: "Não deu para ler o número do pedido. Digite-o abaixo." });
          else update(row.key, await attach(row, order));
        } catch (err) {
          update(row.key, { state: "pending", message: (err as Error).message });
        }
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  // depois de Confirmar tudo, os pedidos novos existem: tenta de novo as que ficaram sem pedido (071, item 4)
  const rowsRef = useRef(rows);
  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);
  useEffect(() => {
    if (!round) return;
    for (const row of rowsRef.current.filter((r) => r.state === "pending" && r.order)) {
      attach(row, row.order).then((patch) => update(row.key, patch), () => undefined);
    }
  }, [round]);

  function print() {
    const tab = window.open("", "_blank");
    abrirPdfVenda({ zpl: rows.map((r) => r.zpl).join("\n"), source_name: "etiquetas",
      campos: { ...camposVazios(), pedido: "etiquetas" } }, tab).catch((err) => setError((err as Error).message));
  }

  function view(row: Row) {
    const tab = window.open("", "_blank");
    abrirPdfVenda({ zpl: row.zpl, source_name: row.file, campos: { ...camposVazios(), pedido: "etiqueta" } }, tab)
      .catch((err) => setError((err as Error).message));
  }

  const done = rows.filter((r) => r.state === "saved" || r.state === "had").length;
  const pending = rows.filter((r) => r.state === "pending");
  return (
    <div className="mt-4 border-t pt-4">
      <label htmlFor="etiquetas-shopee" className="font-semibold">Etiquetas dos pedidos</label>
      <p id="etiquetas-shopee-ajuda" className="text-sm text-muted-foreground mb-2">
        O zip de “Gerar Documentos” (Apenas a Etiqueta de Envio, térmica) ou o .txt. Envie depois de confirmar os pedidos.
      </p>
      <input ref={input} id="etiquetas-shopee" type="file" multiple accept=".zip,.txt" disabled={busy}
        aria-describedby="etiquetas-shopee-ajuda" onChange={(e) => void send([...(e.target.files ?? [])])}
        className="block w-full rounded-md border border-dashed border-input bg-background p-3 text-sm file:mr-3 file:min-h-10 file:cursor-pointer file:rounded-md file:border-0 file:bg-primary file:px-3 file:text-sm file:font-medium file:text-primary-foreground" />
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
      {rows.length > 0 && (
        <div className="mt-3 space-y-3" aria-live="polite">
          <p className="text-sm">
            <strong>{done} de {rows.length}</strong> no pedido{pending.length ? ` · ${pending.length} sem pedido` : ""}
            {busy ? " · lendo…" : ""}
          </p>
          {!busy && <Button type="button" onClick={print}>Imprimir etiquetas ({rows.length})</Button>}
          <ul className="space-y-2">
            {rows.map((row) => <LabelRow key={row.key} row={row} onView={() => view(row)}
              onSave={async (order) => update(row.key, await attach(row, order))} />)}
          </ul>
        </div>
      )}
    </div>
  );
}

function LabelRow({ row, onView, onSave }: { row: Row; onView: () => void; onSave: (order: string) => Promise<void> }) {
  const [order, setOrder] = useState(row.order);
  const [saving, setSaving] = useState(false);
  const Icon = ICON[row.state];
  const id = `pedido-${row.key}`;
  return (
    <li className={`flex gap-3 rounded-md border p-3 text-sm ${row.state === "pending" ? "border-[var(--badge-warning)]" : ""}`}>
      <Icon size={18} aria-hidden className={`mt-0.5 shrink-0 ${row.state === "pending" ? "text-[var(--badge-warning)]"
        : row.state === "saved" || row.state === "had" ? "text-[var(--success)]" : "motion-safe:animate-spin"}`} />
      <div className="min-w-0 flex-1">
        <p className="font-semibold break-words">
          Etiqueta {row.index + 1}{row.order ? ` · pedido ${row.order}` : ""}
        </p>
        <p className="text-xs text-muted-foreground break-all">{row.file}</p>
        <p>{row.message}</p>
        {row.state === "pending" && (
          <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={async (e) => {
            e.preventDefault();
            setSaving(true);
            try { await onSave(order.trim()); } finally { setSaving(false); }
          }}>
            <div>
              <label htmlFor={id} className="text-xs">Número do pedido</label>
              <Input id={id} value={order} onChange={(e) => setOrder(e.target.value)} required maxLength={100}
                className="w-48" autoComplete="off" />
            </div>
            <Button type="submit" variant="outline" disabled={saving}>{saving ? "Guardando…" : "Guardar no pedido"}</Button>
            <Button type="button" variant="ghost" onClick={onView}>Ver etiqueta</Button>
          </form>
        )}
      </div>
    </li>
  );
}
