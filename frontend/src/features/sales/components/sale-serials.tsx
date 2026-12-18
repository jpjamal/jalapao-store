"use client";
/* Números de série do pedido (spec 075): para cada produto, ler pela câmera ou digitar o número de cada unidade, ou
   marcar "sem número de série". Desfazer fica no histórico. A câmera segue aberta até completar o produto. */
import { useCallback, useState } from "react";
import { Camera, CameraOff } from "lucide-react";
import { api } from "@/shared/api/client";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { BarcodeCamera, useCanScan } from "@/shared/components/barcode-camera";
import { type Product } from "@/features/catalog/types";
import { type Sale, type SaleItem } from "@/features/sales/types";
import { SERIAL_FORMATS, acceptSerial, normalizeSerial, serialError } from "@/features/inventory/serials";

function ItemSerials({ sale, item, editable, onChange }: {
  sale: Sale;
  item: SaleItem;
  editable: boolean;
  onChange: (sale: Sale) => void;
}) {
  const serials = item.serials ?? [];
  const skipped = item.serials_skipped ?? 0;
  const missing = item.quantity - serials.length - skipped;
  const canScan = useCanScan();
  const [reading, setReading] = useState(false);
  const [round, setRound] = useState(0);
  const [gtin, setGtin] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cameraProblem, setCameraProblem] = useState("");
  // leitura da câmera esperando confirmação: nada é gravado sem a pessoa ver o que foi lido
  const [pending, setPending] = useState<string | null>(null);

  async function send(path: string, body: object) {
    setBusy(true);
    setError("");
    try {
      const updated = await api<Sale>(`sales/${sale.id}/${path}`, { method: "POST", body: JSON.stringify(body) });
      onChange(updated);
      return updated;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function confirm(code: string) {
    const updated = await send("serials", { product_id: item.product, serial: code });
    if (!updated) return;
    setPending(null);
    const now = updated.items.find((i) => i.product === item.product);
    const left = now ? now.quantity - (now.serials?.length ?? 0) - (now.serials_skipped ?? 0) : 0;
    // ainda falta unidade deste produto: a câmera volta a ler
    if (left > 0) readAgain();
  }

  function readAgain() {
    setPending(null);
    setError("");
    setRound((n) => n + 1);
    setReading(true);
  }

  const known = serials.map((s) => s.serial).join("|");
  const accept = useCallback(
    // número que já está no pedido não conta de novo (a câmera ainda está vendo a mesma etiqueta)
    (raw: string) => {
      const code = acceptSerial(raw, gtin);
      return code && !known.split("|").includes(code) ? code : null;
    },
    [gtin, known],
  );
  const onCode = useCallback((code: string) => { setReading(false); setPending(code); }, []);
  const onStop = useCallback((problem: string) => { setReading(false); setCameraProblem(problem); }, []);

  async function openCamera() {
    setCameraProblem("");
    setError("");
    setPending(null);
    try {
      const product = await api<Product>(`products/${item.product}`);
      setGtin(product.gtin);
    } catch {
      setGtin(null);
    }
    setReading(true);
  }

  return (
    <li>
      <p className="item-title">{item.product_name}</p>
      <p className="text-sm text-muted-foreground">
        {serials.length + skipped} de {item.quantity}
        {skipped ? ` · ${skipped} sem número de série` : ""}
        {missing > 0 ? ` · falta${missing > 1 ? "m" : ""} ${missing}` : " · completo"}
      </p>
      {(serials.length > 0 || skipped > 0) && (
        <ul className="mt-2 flex flex-col gap-2 text-sm">
          {serials.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2">
              <span className="[font-family:var(--font-data)] break-all">
                {s.serial}{s.returned_at ? " · devolvida" : ""}
              </span>
              {editable && !s.returned_at && (
                <Button size="sm" variant="ghost" disabled={busy} aria-label={`Desfazer a leitura ${s.serial}`}
                  onClick={() => void send(`serials/${s.id}/unlink`, {})}>
                  Desfazer
                </Button>
              )}
            </li>
          ))}
          {skipped > 0 && (
            <li className="flex flex-wrap items-center justify-between gap-2">
              <span>{skipped}× sem número de série</span>
              {editable && (
                <Button size="sm" variant="ghost" disabled={busy}
                  onClick={() => void send("serials/unskip", { product_id: item.product })}>
                  Desfazer
                </Button>
              )}
            </li>
          )}
        </ul>
      )}
      {error && <p role="alert" className="text-destructive text-sm mt-2 whitespace-pre-line">{error}</p>}
      {editable && missing > 0 && (
        <div className="mt-3 flex flex-col gap-3">
          {pending ? (
            <div className="border rounded-md p-3 flex flex-col gap-3" role="group" aria-label="Confirmar leitura">
              <p className="text-sm">
                Lido: <strong className="[font-family:var(--font-data)] break-all text-base">{pending}</strong>
              </p>
              <p className="text-sm text-muted-foreground">
                Confira com o S/N da caixa ou da etiqueta antes de gravar.
              </p>
              <div className="flex flex-col gap-3 sm:flex-row">
                <Button disabled={busy} onClick={() => void confirm(pending)}>Gravar número</Button>
                <Button variant="outline" disabled={busy} onClick={readAgain}><Camera aria-hidden /> Ler de novo</Button>
                <Button variant="ghost" disabled={busy} onClick={() => setPending(null)}>Cancelar</Button>
              </div>
            </div>
          ) : reading ? (
            <>
              <BarcodeCamera key={round} formats={SERIAL_FORMATS} accept={accept} onCode={onCode} onStop={onStop} />
              <p className="text-sm text-muted-foreground">
                Aponte para o número de série (S/N) ou a etiqueta QR da loja. Código de barras de produto (EAN/UPC) e link
                são ignorados.
              </p>
              <Button variant="outline" onClick={() => setReading(false)}><CameraOff aria-hidden /> Parar câmera</Button>
            </>
          ) : (
            <>
              {cameraProblem && <p className="text-sm">{cameraProblem}</p>}
              <div className="flex flex-col gap-3 sm:flex-row">
                {canScan && (
                  <Button disabled={busy} onClick={() => void openCamera()}><Camera aria-hidden /> Ler pela câmera</Button>
                )}
                <Button variant="outline" disabled={busy}
                  onClick={() => void send("serials/skip", { product_id: item.product })}>
                  Sem número de série
                </Button>
              </div>
            </>
          )}
          <form className="flex flex-col gap-2 sm:flex-row sm:items-end" noValidate onSubmit={async (e) => {
            e.preventDefault();
            const code = normalizeSerial(typed);
            const problem = serialError(code);
            if (problem) {
              setError(problem);
              return;
            }
            if (await send("serials", { product_id: item.product, serial: code })) setTyped("");
          }}>
            <div className="flex-1">
              <label htmlFor={`serie-${item.id}`} className="text-sm">Ou digite o número de série</label>
              <Input id={`serie-${item.id}`} autoComplete="off" autoCapitalize="characters" maxLength={64}
                value={typed} onChange={(e) => setTyped(e.target.value)} />
            </div>
            <Button variant="outline" disabled={busy || !typed.trim()}>Gravar número</Button>
          </form>
        </div>
      )}
    </li>
  );
}

export function SaleSerials({ sale, onChange }: { sale: Sale; onChange: (sale: Sale) => void }) {
  const editable = sale.status === "confirmed";
  const total = sale.items.reduce((n, i) => n + i.quantity, 0);
  const done = sale.items.reduce((n, i) => n + (i.serials?.length ?? 0) + (i.serials_skipped ?? 0), 0);
  if (!editable && done === 0) return null;
  return (
    <div>
      <h3>Números de série</h3>
      <p className="text-sm text-muted-foreground mb-2">
        {done} de {total} unidades. Leia ao embalar: numa devolução, o número mostra se a unidade que voltou é a que saiu.
      </p>
      <ul className="item-list">
        {sale.items.map((item) => (
          <ItemSerials key={item.id} sale={sale} item={item} editable={editable} onChange={onChange} />
        ))}
      </ul>
    </div>
  );
}
