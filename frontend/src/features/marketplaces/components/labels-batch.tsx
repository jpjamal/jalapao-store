"use client";
import { useEffect, useRef, useState } from "react";
import { CircleAlert, CircleCheck, Clock, LoaderCircle } from "lucide-react";
import { api } from "@/shared/api/client";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { camposVazios } from "@/features/tools/lib/etiquetas";
import { abrirPdfVenda, lerZplVenda } from "@/features/sales/label";
import { matchOrder, readZip, splitLabels } from "@/features/marketplaces/labels";

/* Etiquetas em lote (specs 071 e 072): cada etiqueta do arquivo vai para o pedido com o número lido nela. Pedido que já está
   na loja recebe na hora; pedido novo da planilha espera aqui na tela e recebe ao Confirmar tudo. A etiqueta tem o endereço
   do cliente, então a que espera não é gravada no servidor antes de o pedido entrar. */
type State = "waiting" | "reading" | "saved" | "had" | "queued" | "pending";
type Row = {
  key: string; file: string; index: number; zpl: string; read: string; order: string; state: State; message: string;
};
type Attach = { status: "saved" | "has_label" | "not_found" | "ambiguous"; reference: string | null };
type Patch = Partial<Row>;

const AMBIGUOUS = "Mais de um pedido combina com este número. Escolha o pedido abaixo.";
const queued = (order: string): Patch => ({ state: "queued", order, message: `Vai para o pedido ${order} quando você confirmar.` });

async function attach(row: Row, order: string): Promise<Attach> {
  return api<Attach>("sales/attach-label", {
    method: "POST",
    body: JSON.stringify({ order_id: order, zpl: row.zpl, source_name: row.file }),
  });
}

/* Guarda num pedido da loja; se o número for de um pedido novo da planilha, a etiqueta espera por ele. */
async function place(row: Row, number: string, newOrders: string[]): Promise<Patch> {
  const result = await attach(row, number);
  const order = result.reference || number;
  if (result.status === "saved") return { state: "saved", order, message: "Guardada no pedido." };
  if (result.status === "has_label") return { state: "had", order, message: "O pedido já tinha etiqueta; ficou a de antes." };
  if (result.status === "ambiguous") return { state: "pending", message: AMBIGUOUS };
  const fresh = matchOrder(number, newOrders);
  if (fresh) return queued(fresh);
  return { state: "pending", message: "Nenhum pedido com este número, nem na loja nem na planilha enviada. Escolha o pedido abaixo." };
}

const ICON = { waiting: LoaderCircle, reading: LoaderCircle, saved: CircleCheck, had: CircleCheck, queued: Clock, pending: CircleAlert };
const DONE: State[] = ["saved", "had"];

/* `newOrders`: números dos pedidos novos da planilha, ainda não confirmados. `round` sobe a cada Confirmar tudo.
   `onQueued` avisa quais pedidos novos têm etiqueta esperando (nulo quando nenhuma etiqueta foi enviada). */
export function LabelsBatch({ round, newOrders, onQueued }: {
  round: number; newOrders: string[]; onQueued: (orders: string[] | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const update = (key: string, patch: Patch) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const ordersRef = useRef(newOrders);
  const rowsRef = useRef(rows);
  useEffect(() => {
    ordersRef.current = newOrders;
  }, [newOrders]);
  useEffect(() => {
    rowsRef.current = rows;
    onQueued(rows.length ? rows.filter((r) => r.state === "queued").map((r) => r.order) : null);
  }, [rows, onQueued]);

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
        key: crypto.randomUUID(), file: t.name, index, zpl, read: "", order: "", state: "waiting" as State, message: "",
      })));
      if (!found.length) throw new Error("Nenhuma etiqueta no arquivo. Envie o zip ou o .txt de etiquetas térmicas.");
      setRows(found);
      // uma por vez: o desenho da etiqueta tem limite de pedidos por segundo
      for (const row of found) {
        update(row.key, { state: "reading", message: "Lendo o número do pedido…" });
        try {
          const read = (await lerZplVenda(row.zpl)).pedido;
          if (!read) update(row.key, { state: "pending", message: "Não deu para ler o número do pedido. Escolha o pedido abaixo." });
          else update(row.key, { read, ...(await place(row, read, ordersRef.current)) });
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

  // planilha enviada depois das etiquetas: as que não acharam pedido procuram entre os novos
  useEffect(() => {
    for (const row of rowsRef.current.filter((r) => r.state === "pending" && r.read)) {
      const fresh = matchOrder(row.read, newOrders);
      if (fresh) update(row.key, queued(fresh));
    }
  }, [newOrders]);

  // depois de Confirmar tudo os pedidos novos existem: guarda as etiquetas que esperavam
  useEffect(() => {
    if (!round) return;
    for (const row of rowsRef.current.filter((r) => r.state === "queued")) {
      attach(row, row.order).then(
        (result) => update(row.key, result.status === "saved" ? { state: "saved", message: "Guardada no pedido." }
          : result.status === "has_label" ? { state: "had", message: "O pedido já tinha etiqueta; ficou a de antes." }
          : { state: "pending", message: `O pedido ${row.order} não entrou na loja. Confirme-o ou escolha outro abaixo.` }),
        (err) => update(row.key, { state: "pending", message: (err as Error).message }),
      );
    }
  }, [round]);

  function open(zpl: string, name: string) {
    const tab = window.open("", "_blank");
    abrirPdfVenda({ zpl, source_name: name, campos: { ...camposVazios(), pedido: name } }, tab)
      .catch((err) => setError((err as Error).message));
  }

  const done = rows.filter((r) => DONE.includes(r.state)).length;
  const waiting = rows.filter((r) => r.state === "queued").length;
  const pending = rows.filter((r) => r.state === "pending").length;
  const taken = new Set(rows.filter((r) => r.state === "queued").map((r) => r.order));
  const free = newOrders.filter((o) => !taken.has(o));
  return (
    <div className="mt-4 border-t pt-4">
      <label htmlFor="etiquetas-shopee" className="font-semibold">Etiquetas dos pedidos</label>
      <p id="etiquetas-shopee-ajuda" className="text-sm text-muted-foreground mb-2">
        O zip de “Gerar Documentos” (Apenas a Etiqueta de Envio, térmica) ou o .txt. Pode enviar junto com a planilha:
        a etiqueta de pedido novo é guardada quando você confirmar.
      </p>
      <input ref={input} id="etiquetas-shopee" type="file" multiple accept=".zip,.txt" disabled={busy}
        aria-describedby="etiquetas-shopee-ajuda" onChange={(e) => void send([...(e.target.files ?? [])])}
        className="block w-full rounded-md border border-dashed border-input bg-background p-3 text-sm file:mr-3 file:min-h-10 file:cursor-pointer file:rounded-md file:border-0 file:bg-primary file:px-3 file:text-sm file:font-medium file:text-primary-foreground" />
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
      {rows.length > 0 && (
        <div className="mt-3 space-y-3" aria-live="polite">
          <p className="text-sm">
            <strong>{done} de {rows.length}</strong> no pedido
            {waiting ? ` · ${waiting} esperando confirmar` : ""}{pending ? ` · ${pending} sem pedido` : ""}{busy ? " · lendo…" : ""}
          </p>
          {!busy && <Button type="button" onClick={() => open(rows.map((r) => r.zpl).join("\n"), "etiquetas")}>
            Imprimir etiquetas ({rows.length})</Button>}
          <ul className="space-y-2">
            {rows.map((row) => <LabelRow key={row.key} row={row} free={free} onView={() => open(row.zpl, row.file)}
              onChoose={async (order) => update(row.key, free.includes(order) ? queued(order) : await place(row, order, newOrders))} />)}
          </ul>
        </div>
      )}
    </div>
  );
}

const OTHER = "__outro__";

/* Etiqueta sem pedido: escolhe um pedido novo da planilha, ou digita o número de outro. */
function LabelRow({ row, free, onView, onChoose }: {
  row: Row; free: string[]; onView: () => void; onChoose: (order: string) => Promise<void>;
}) {
  const [choice, setChoice] = useState(free[0] ?? OTHER);
  const [typed, setTyped] = useState(row.read);
  const [saving, setSaving] = useState(false);
  const Icon = ICON[row.state];
  const selected = free.includes(choice) ? choice : OTHER;
  const tone = row.state === "pending" ? "text-[var(--badge-warning)]"
    : DONE.includes(row.state) ? "text-[var(--success)]" : row.state === "queued" ? "" : "motion-safe:animate-spin";
  return (
    <li className={`flex gap-3 rounded-md border p-3 text-sm ${row.state === "pending" ? "border-[var(--badge-warning)]" : "border-separator"}`}>
      <Icon size={18} aria-hidden className={`mt-0.5 shrink-0 ${tone}`} />
      <div className="min-w-0 flex-1">
        <p className="font-semibold break-words">
          Etiqueta {row.index + 1}{row.order || row.read ? ` · pedido ${row.order || row.read}` : ""}
        </p>
        <p className="text-xs text-muted-foreground break-all">{row.file}</p>
        <p>{row.message}</p>
        {row.state === "pending" && (
          <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={async (e) => {
            e.preventDefault();
            setSaving(true);
            try { await onChoose(selected === OTHER ? typed.trim() : selected); } finally { setSaving(false); }
          }}>
            {free.length > 0 && (
              <div>
                <label htmlFor={`escolha-${row.key}`} className="text-xs">Pedido</label>
                <select id={`escolha-${row.key}`} value={selected} onChange={(e) => setChoice(e.target.value)}
                  className="block h-10 rounded-md border border-input bg-background px-2 text-sm">
                  {free.map((o) => <option key={o} value={o}>{o} (novo, sem etiqueta)</option>)}
                  <option value={OTHER}>Outro número…</option>
                </select>
              </div>
            )}
            {selected === OTHER && (
              <div>
                <label htmlFor={`pedido-${row.key}`} className="text-xs">Número do pedido</label>
                <Input id={`pedido-${row.key}`} value={typed} onChange={(e) => setTyped(e.target.value)} required maxLength={100}
                  className="w-48" autoComplete="off" />
              </div>
            )}
            <Button type="submit" variant="outline" disabled={saving}>{saving ? "Guardando…" : "Guardar no pedido"}</Button>
            <Button type="button" variant="ghost" onClick={onView}>Ver etiqueta</Button>
          </form>
        )}
      </div>
    </li>
  );
}
