"use client";
/* Números de série (spec 075): procurar uma unidade pelo número, ver o histórico, conferir uma devolução e reimprimir a
   etiqueta das peças geradas na produção (spec 076). */
import { useCallback, useState } from "react";
import { Camera, CameraOff, Printer, Search } from "lucide-react";
import { api } from "@/shared/api/client";
import { useApi } from "@/shared/hooks/use-api";
import { type Page } from "@/shared/api/types";
import { Card } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { PageHeader } from "@/shared/components/page-header";
import { Empty, ErrorMessage, ListSkeleton } from "@/shared/components/feedback";
import { Pagination } from "@/shared/components/pagination";
import { useListQuery } from "@/shared/hooks/use-list-query";
import { ClearFilters, FilterSelect, ListToolbar, SearchBox } from "@/shared/components/list-toolbar";
import { StatusBadge, type StatusKey } from "@/shared/lib/status";
import { BarcodeCamera, useCanScan } from "@/shared/components/barcode-camera";
import { SERIAL_FORMATS, SERIAL_STATUS, acceptSerial, normalizeSerial, serialError } from "@/features/inventory/serials";
import { folhaSeriaisHtml, imprimirFolha } from "@/features/tools/lib/etiquetas-qr";
import { diaBr } from "@/features/sales/supply-kit";

export type SerialEvent = {
  kind: string;
  kind_label: string;
  created_at: string;
  sale: string | null;
  sale_reference: string;
  sale_sold_on: string | null;
  receipt: string | null;
  notes: string;
  actor_name: string;
};
export type SerialUnit = {
  id: string;
  product: string;
  product_name: string;
  product_sku: string;
  serial: string;
  source: "manufacturer" | "generated";
  status: StatusKey & ("available" | "sold" | "returned" | "void");
  status_label: string;
  created_at: string;
  events: SerialEvent[];
  open_sale: { id: string; reference: string; sold_on: string; status: string } | null;
};

const quando = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const acceptAny = (raw: string) => acceptSerial(raw, null);

function eventText(e: SerialEvent) {
  const pedido = e.sale ? ` · pedido ${e.sale_reference || "sem referência"}${e.sale_sold_on ? ` de ${diaBr(e.sale_sold_on)}` : ""}` : "";
  return `${e.kind_label}${pedido}${e.notes ? ` · ${e.notes}` : ""}`;
}

function UnitCard({ unit, onChanged, checking }: { unit: SerialUnit; onChanged: (u: SerialUnit) => void; checking: boolean }) {
  const [notes, setNotes] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sale = unit.open_sale;
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="[font-family:var(--font-data)] text-lg break-all">{unit.serial}</p>
          <p className="item-title">{unit.product_name}</p>
          <p className="text-sm text-muted-foreground">
            {unit.product_sku} · {unit.source === "generated" ? "gerado pela loja" : "do fabricante"}
          </p>
        </div>
        <StatusBadge status={unit.status} label={SERIAL_STATUS[unit.status]} />
      </div>
      {checking && (
        sale ? (
          <p role="status" className="mt-3 text-success font-semibold">
            Confere: esta unidade saiu no pedido {sale.reference || "sem referência"} de {diaBr(sale.sold_on)}.
          </p>
        ) : (
          <p role="alert" className="mt-3 text-destructive font-semibold">
            Atenção: esta unidade não está registrada como vendida ({SERIAL_STATUS[unit.status].toLowerCase()}).
            Se veio numa devolução, confira o pedido antes de aceitar.
          </p>
        )
      )}
      <h3 className="mt-4">Histórico</h3>
      <ul className="item-list compacta text-sm">
        {unit.events.map((e, n) => (
          <li key={n}>
            <span className="text-muted-foreground">{quando(e.created_at)}</span> · {eventText(e)}
            {e.actor_name ? <span className="text-muted-foreground"> · {e.actor_name}</span> : null}
          </li>
        ))}
      </ul>
      <ErrorMessage message={error} />
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
        {sale && !confirming && (
          <Button onClick={() => setConfirming(true)}>Registrar devolução</Button>
        )}
        {unit.source === "generated" && (
          <Button variant="outline" onClick={() => {
            setError(imprimirFolha(folhaSeriaisHtml({ itens: [{ serial: unit.serial, produto: unit.product_name }], colunas: 3 })) ?? "");
          }}>
            <Printer aria-hidden /> Imprimir etiqueta
          </Button>
        )}
      </div>
      {sale && confirming && (
        <form className="mt-4 flex flex-col gap-3" onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            onChanged(await api<SerialUnit>(`serials/${unit.id}/return`, { method: "POST", body: JSON.stringify({ notes }) }));
            setConfirming(false);
          } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
          } finally {
            setBusy(false);
          }
        }}>
          <p className="text-sm">
            Marca a unidade como devolvida do pedido {sale.reference || "sem referência"}. Não mexe no estoque nem no
            dinheiro: isso continua no cancelamento do pedido.
          </p>
          <div>
            <label htmlFor={`obs-${unit.id}`}>Observação (opcional)</label>
            <Input id={`obs-${unit.id}`} maxLength={300} value={notes} onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex.: voltou com a caixa aberta" />
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button disabled={busy}>{busy ? "Registrando…" : "Confirmar devolução"}</Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setConfirming(false)}>Cancelar</Button>
          </div>
        </form>
      )}
    </Card>
  );
}

export default function SerialsPage() {
  const canScan = useCanScan();
  const [reading, setReading] = useState(false);
  const [cameraProblem, setCameraProblem] = useState("");
  const [typed, setTyped] = useState("");
  const [looked, setLooked] = useState<{ code: string; units: SerialUnit[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const q = useListQuery({ status: "" });
  const list = useApi<Page<SerialUnit>>(`serials?${q.queryString}`);

  const lookup = useCallback(async (code: string) => {
    setBusy(true);
    setError("");
    try {
      const page = await api<Page<SerialUnit>>(`serials?serial=${encodeURIComponent(code)}`);
      setLooked({ code, units: page.results });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }, []);
  const onCode = useCallback((code: string) => { setReading(false); void lookup(code); }, [lookup]);
  const onStop = useCallback((problem: string) => { setReading(false); setCameraProblem(problem); }, []);
  const { reload } = list;

  return (
    <>
      <PageHeader
        title="Números de série"
        description="Procure uma unidade pelo número para ver por onde ela passou ou conferir uma devolução."
      />
      <Card className="mb-5">
        <h2>Conferir uma unidade</h2>
        <p className="text-sm text-muted-foreground mb-3">
          Numa devolução, leia o número da unidade que voltou: o sistema diz se ela saiu da loja e em qual pedido.
        </p>
        {reading ? (
          <>
            <BarcodeCamera formats={SERIAL_FORMATS} accept={acceptAny} onCode={onCode} onStop={onStop} />
            <Button className="mt-3" variant="outline" onClick={() => setReading(false)}><CameraOff aria-hidden /> Parar câmera</Button>
          </>
        ) : (
          <>
            {cameraProblem && <p className="mb-3">{cameraProblem}</p>}
            {canScan && (
              <Button className="w-full sm:w-auto" disabled={busy} onClick={() => { setCameraProblem(""); setReading(true); }}>
                <Camera aria-hidden /> Ler pela câmera
              </Button>
            )}
          </>
        )}
        <form className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end" noValidate onSubmit={(e) => {
          e.preventDefault();
          const code = normalizeSerial(typed);
          const problem = serialError(code);
          setError(problem ?? "");
          if (!problem) void lookup(code);
        }}>
          <div className="flex-1">
            <label htmlFor="numero">Número de série</label>
            <Input id="numero" autoComplete="off" autoCapitalize="characters" maxLength={64} value={typed}
              onChange={(e) => setTyped(e.target.value)} />
          </div>
          <Button variant="outline" disabled={busy}><Search aria-hidden /> {busy ? "Procurando…" : "Procurar"}</Button>
        </form>
        <ErrorMessage message={error} />
      </Card>
      {looked && (
        <section className="mb-5 flex flex-col gap-4" aria-label="Resultado da busca">
          {looked.units.length ? (
            looked.units.map((unit) => (
              <UnitCard key={unit.id} unit={unit} checking onChanged={(u) => {
                setLooked((prev) => prev && { ...prev, units: prev.units.map((x) => (x.id === u.id ? u : x)) });
                reload();
              }} />
            ))
          ) : (
            <Card>
              <p role="alert" className="text-destructive font-semibold break-all">
                O número {looked.code} não está registrado em nenhum pedido nem entrada da loja.
              </p>
              <p className="text-sm mt-2">
                Se ele veio numa devolução, não é uma unidade que a loja registrou na saída. Guarde o vídeo da abertura do
                pacote e as fotos do número para a disputa.
              </p>
            </Card>
          )}
        </section>
      )}
      <Card>
        <h2>Unidades registradas</h2>
        <ListToolbar activeCount={q.activeFilterCount}>
          <SearchBox value={q.search} onChange={q.setSearch} placeholder="Número, produto ou SKU…" />
          <FilterSelect label="Situação" value={q.filters.status} onChange={(v) => q.setFilter("status", v)}
            options={Object.entries(SERIAL_STATUS)} />
          <ClearFilters visible={q.hasActiveFilters} onClick={q.clear} />
        </ListToolbar>
        <ErrorMessage message={list.error} />
        {!list.data ? (
          <ListSkeleton label="Carregando números de série…" />
        ) : !list.data.results.length ? (
          q.hasActiveFilters ? <Empty onClear={q.clear} /> : (
            <Empty>Nenhum número de série ainda. Eles aparecem ao ler na janela do pedido ou ao gerar na produção.</Empty>
          )
        ) : (
          <div className="overflow-auto">
            <table className="data-table">
              <thead>
                <tr><th>Número</th><th>Produto</th><th>Situação</th><th>Pedido</th></tr>
              </thead>
              <tbody>
                {list.data.results.map((u) => (
                  <tr key={u.id}>
                    <td data-label="Número">
                      <button type="button" className="underline [font-family:var(--font-data)] break-all text-left min-h-11"
                        onClick={() => { setTyped(u.serial); void lookup(u.serial); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                        {u.serial}
                      </button>
                    </td>
                    <td data-label="Produto">{u.product_name}</td>
                    <td data-label="Situação"><StatusBadge status={u.status} label={SERIAL_STATUS[u.status]} /></td>
                    <td data-label="Pedido">
                      {u.open_sale ? `${u.open_sale.reference || "sem referência"} · ${diaBr(u.open_sale.sold_on)}` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination count={list.data?.count || 0} noun={["unidade", "unidades"]} page={q.page} hasNext={!!list.data?.next}
          onPage={q.setPage} />
      </Card>
    </>
  );
}
