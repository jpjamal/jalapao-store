"use client";
/* Escanear código de barras no celular (spec 074): lê o código pela câmera (ou digitado), acha o produto e abre a compra
   já preenchida. Código sem produto: ligar a um produto existente ou cadastrar um novo. Nada é gravado sem confirmar. */
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Camera, CameraOff, ScanBarcode } from "lucide-react";
import { api } from "@/shared/api/client";
import { type Page } from "@/shared/api/types";
import { type Product } from "@/features/catalog/types";
import { allProducts } from "@/features/catalog/api";
import { ProductPicker } from "@/features/catalog/components/product-picker";
import { Card } from "@/shared/ui/card";
import { Button, buttonVariants } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { PageHeader } from "@/shared/components/page-header";
import { ErrorMessage } from "@/shared/components/feedback";
import { FormActions } from "@/shared/components/form-actions";
import { FormErrorsProvider, useFormErrors } from "@/shared/components/form-errors";
import { MAX_AMOUNT } from "@/shared/lib/money";
import { brl } from "@/shared/lib/format";
import { FORMATS, fromDetector, gtinError, normalizeGtin, purchaseDefaults } from "@/features/inventory/scan";

/* Leitor de código do navegador (Chrome no Android). Não está nos tipos do TypeScript. */
type Detected = { rawValue: string; format: string };
type Detector = { detect: (source: HTMLVideoElement) => Promise<Detected[]> };
type DetectorClass = {
  new (options: { formats: string[] }): Detector;
  getSupportedFormats: () => Promise<string[]>;
};
const detectorClass = () =>
  (globalThis as unknown as { BarcodeDetector?: DetectorClass }).BarcodeDetector;

type LastPurchase = { supplier: string; unit_cost: string };
type Found =
  | { kind: "product"; code: string; product: Product; defaults: ReturnType<typeof purchaseDefaults> }
  | { kind: "missing"; code: string };

const today = () => new Date().toLocaleDateString("en-CA");
const semAssinatura = () => () => {};
const NO_PRODUCTS: Product[] = [];

/* Câmera traseira lendo um quadro a cada 250 ms; para ao achar um código válido, ao sair da tela e com o app no fundo. */
function CameraReader({ onCode, onStop }: { onCode: (code: string) => void; onStop: (problem: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
    const onHide = () => {
      if (document.hidden) {
        stop();
        onStop("");
      }
    };
    document.addEventListener("visibilitychange", onHide);
    (async () => {
      const Klass = detectorClass();
      try {
        if (!Klass || !navigator.mediaDevices?.getUserMedia) throw new Error("sem leitor");
        const supported = await Klass.getSupportedFormats();
        const formats = FORMATS.filter((f) => supported.includes(f));
        if (!formats.length) throw new Error("sem leitor");
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (stopped || !videoRef.current) return stop();
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        const detector = new Klass({ formats });
        const tick = async () => {
          if (stopped || !videoRef.current) return;
          try {
            for (const item of await detector.detect(videoRef.current)) {
              const code = fromDetector(item.rawValue, item.format);
              // leitura com dígito verificador errado é leitura ruim: continua tentando
              if (!gtinError(code)) {
                navigator.vibrate?.(80);
                stop();
                onCode(code);
                return;
              }
            }
          } catch {
            // quadro que o leitor não conseguiu ler: tenta o próximo
          }
          timer = setTimeout(tick, 250);
        };
        tick();
      } catch (err) {
        if (stopped) return;
        stop();
        const name = err instanceof Error ? err.name : "";
        onStop(
          name === "NotAllowedError"
            ? "O navegador não deixou usar a câmera. Libere a câmera para este site nas permissões do Chrome, ou digite o código."
            : name === "NotFoundError"
              ? "Nenhuma câmera encontrada neste aparelho. Digite o código."
              : err instanceof Error && err.message === "sem leitor"
                ? "Este navegador não lê código de barras. Use o Chrome no Android, ou digite o código."
                : "Não foi possível abrir a câmera. Digite o código.",
        );
      }
    })();
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      stop();
    };
  }, [onCode, onStop]);
  return (
    <div className="relative overflow-hidden rounded-md border border-separator bg-black aspect-[4/3] max-h-[60vh]">
      <video ref={videoRef} muted playsInline className="h-full w-full object-cover" aria-label="Imagem da câmera" />
      {/* faixa de mira: onde colocar o código */}
      <div aria-hidden className="pointer-events-none absolute inset-x-[10%] top-1/2 h-1/3 -translate-y-1/2 rounded-md border-2 border-primary" />
    </div>
  );
}

function Purchase({ found, onDone }: { found: Extract<Found, { kind: "product" }>; onDone: (message: string) => void }) {
  const form = useFormErrors();
  const { product, defaults } = found;
  const [quantity, setQuantity] = useState(defaults.quantity);
  const [cost, setCost] = useState(defaults.unit_cost);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // chave da tentativa: tocar duas vezes em confirmar não grava duas compras
  const [key] = useState(() => crypto.randomUUID());
  return (
    <Card>
      <p className="text-sm text-muted-foreground">Código {found.code}</p>
      <h2 className="mt-1">{product.name}</h2>
      <p className="text-sm text-muted-foreground mb-4">
        {[product.sku, `${product.quantity.toLocaleString("pt-BR")} em estoque`].join(" · ")}
      </p>
      <ErrorMessage message={error} />
      <FormErrorsProvider errors={form.errors}>
        <form {...form.formProps}
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            const data = new FormData(e.currentTarget);
            try {
              await api("receipts", {
                method: "POST",
                body: JSON.stringify({
                  idempotency_key: key,
                  product_id: product.id,
                  kind: "purchase",
                  quantity: Number(quantity),
                  unit_cost: cost,
                  occurred_on: data.get("occurred_on"),
                  supplier: data.get("supplier"),
                }),
              });
              onDone(`Compra registrada: ${Number(quantity).toLocaleString("pt-BR")} × ${product.name}. Fica a pagar em Compras / produção.`);
            } catch (err) {
              setError(form.report(err));
              setBusy(false);
            }
          }}
        >
          <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="quantity">Quantidade</label>
              <Input id="quantity" name="quantity" type="number" inputMode="numeric" min="1" max="1000000" step="1" required
                value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            </div>
            <div>
              <label htmlFor="unit_cost">Custo por unidade (R$)</label>
              <Input id="unit_cost" name="unit_cost" type="number" inputMode="decimal" min="0" step="0.01" max={MAX_AMOUNT}
                required value={cost} onChange={(e) => setCost(e.target.value)} />
            </div>
            <div>
              <label htmlFor="supplier">Fornecedor (opcional)</label>
              <Input id="supplier" name="supplier" maxLength={200} defaultValue={defaults.supplier} />
            </div>
            <div>
              <label htmlFor="occurred_on">Data da compra</label>
              <Input id="occurred_on" name="occurred_on" type="date" required defaultValue={today()} max={today()} />
            </div>
          </fieldset>
          <p className="my-4 font-semibold">Total: {brl(Number(cost) * Number(quantity))}</p>
          <FormActions>
            <Button disabled={busy}>{busy ? "Registrando…" : "Registrar compra"}</Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => onDone("")}>Ler outro código</Button>
          </FormActions>
        </form>
      </FormErrorsProvider>
    </Card>
  );
}

function Missing({ code, onLinked, onCancel }: { code: string; onLinked: () => void; onCancel: () => void }) {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [productId, setProductId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const ctrl = new AbortController();
    allProducts(ctrl.signal)
      .then(setProducts)
      .catch((err) => { if (!ctrl.signal.aborted) setError(err instanceof Error ? err.message : String(err)); });
    return () => ctrl.abort();
  }, []);
  // só produto sem código e que recebe compra (kit não tem estoque próprio)
  const options = (products ?? NO_PRODUCTS).filter((p) => !p.gtin && !p.is_kit);
  return (
    <Card>
      <p className="text-sm text-muted-foreground">Código {code}</p>
      <h2 className="mt-1">Nenhum produto com este código</h2>
      <ErrorMessage message={error} />
      <section className="mt-4">
        <h3 className="font-semibold">Ligar a um produto que já existe</h3>
        <p className="text-sm text-muted-foreground mb-2">Aparecem só os produtos sem código de barras.</p>
        <label htmlFor="ligar" className="sr-only">Produto</label>
        <ProductPicker id="ligar" products={options} value={productId} disabled={busy || products === null}
          placeholder={products === null ? "Carregando produtos…" : "Digite para procurar…"}
          onChange={(id) => setProductId(id)} />
        <FormActions>
          <Button disabled={busy || !productId} onClick={async () => {
            setBusy(true);
            setError("");
            try {
              await api(`products/${productId}`, { method: "PATCH", body: JSON.stringify({ gtin: code }) });
              onLinked();
            } catch (err) {
              setError(err instanceof Error ? err.message : String(err));
              setBusy(false);
            }
          }}>
            {busy ? "Ligando…" : "Ligar código e lançar compra"}
          </Button>
        </FormActions>
      </section>
      <section className="mt-6 border-t border-separator pt-4">
        <h3 className="font-semibold">Ou cadastrar um produto novo</h3>
        <p className="text-sm text-muted-foreground mb-3">O cadastro abre com o código preenchido; ao salvar, volta para a compra.</p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link className={`${buttonVariants({ variant: "outline" })} [font-family:var(--font-display)]`}
            href={`/produtos?novo=1&gtin=${encodeURIComponent(code)}&voltar=escanear`}>
            Cadastrar produto novo
          </Link>
          <Button type="button" variant="outline" onClick={onCancel}>Ler outro código</Button>
        </div>
      </section>
    </Card>
  );
}

export default function ScanPage() {
  // ?gtin=<código>: volta do cadastro de produto novo, abre a compra dele
  const linkCode = useSyncExternalStore(semAssinatura, () => new URLSearchParams(window.location.search).get("gtin"), () => null);
  const canScan = useSyncExternalStore(semAssinatura, () => !!detectorClass(), () => false);
  const [scanning, setScanning] = useState(false);
  const [cameraProblem, setCameraProblem] = useState("");
  const [typed, setTyped] = useState("");
  const [typedError, setTypedError] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const usedLink = useRef(false);

  const lookup = useCallback(async (raw: string) => {
    const code = normalizeGtin(raw);
    setError("");
    setBusy(true);
    try {
      const page = await api<Page<Product>>(`products?gtin=${encodeURIComponent(code)}`);
      const product = page.results[0];
      if (!product) {
        setFound({ kind: "missing", code });
        return;
      }
      const last = await api<Page<LastPurchase>>(
        `receipts?product=${product.id}&kind=purchase&status=confirmed&ordering=-occurred_on,-created_at`,
      );
      setFound({ kind: "product", code, product, defaults: purchaseDefaults(last.results[0], product.cost_price) });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (!linkCode || usedLink.current || gtinError(normalizeGtin(linkCode))) return;
    usedLink.current = true;
    // o endereço volta a ser /escanear: recarregar não abre de novo a mesma compra
    window.history.replaceState(null, "", window.location.pathname);
    void lookup(linkCode);
  }, [linkCode, lookup]);

  const onCode = useCallback((code: string) => {
    setScanning(false);
    setNotice("");
    void lookup(code);
  }, [lookup]);
  const onStop = useCallback((problem: string) => {
    setScanning(false);
    setCameraProblem(problem);
  }, []);
  const again = (message: string) => {
    setFound(null);
    setNotice(message);
    setTyped("");
    if (canScan && !cameraProblem) setScanning(true);
  };

  return (
    <>
      <PageHeader
        title="Escanear"
        description="Aponte a câmera para o código de barras do produto para lançar uma compra ou cadastrar o produto."
      />
      {notice && <p role="status" className="text-success mb-4">{notice}</p>}
      <ErrorMessage message={error} />
      {found?.kind === "product" ? (
        found.product.is_kit ? (
          <Card>
            <h2>{found.product.name}</h2>
            <p className="my-3">Este código é de um kit. Kit não tem estoque próprio: lance a compra de cada peça.</p>
            <Button variant="outline" onClick={() => again("")}>Ler outro código</Button>
          </Card>
        ) : (
          <Purchase key={found.code} found={found} onDone={again} />
        )
      ) : found?.kind === "missing" ? (
        <Missing code={found.code} onLinked={() => void lookup(found.code)} onCancel={() => again("")} />
      ) : (
        <Card>
          {scanning ? (
            <>
              <CameraReader onCode={onCode} onStop={onStop} />
              <p className="text-sm text-muted-foreground mt-3">Coloque o código dentro da faixa, com boa luz.</p>
              <FormActions>
                <Button variant="outline" onClick={() => setScanning(false)}>
                  <CameraOff aria-hidden /> Parar câmera
                </Button>
              </FormActions>
            </>
          ) : (
            <>
              {cameraProblem && <p className="mb-4">{cameraProblem}</p>}
              {canScan && (
                <Button className="w-full sm:w-auto" disabled={busy} onClick={() => {
                  setCameraProblem("");
                  setNotice("");
                  setScanning(true);
                }}>
                  <Camera aria-hidden /> Abrir câmera
                </Button>
              )}
              {!canScan && !cameraProblem && (
                <p className="mb-4">Este navegador não lê código de barras pela câmera. Use o Chrome no Android, ou digite o código.</p>
              )}
            </>
          )}
          <form className="mt-6 border-t border-separator pt-4" noValidate onSubmit={(e) => {
            e.preventDefault();
            const code = normalizeGtin(typed);
            const problem = gtinError(code);
            setTypedError(problem ?? "");
            if (!problem) {
              setScanning(false);
              setNotice("");
              void lookup(code);
            }
          }}>
            <label htmlFor="codigo">Ou digite o código de barras</label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Input id="codigo" inputMode="numeric" autoComplete="off" maxLength={30} placeholder="8, 12, 13 ou 14 dígitos"
                value={typed} onChange={(e) => { setTyped(e.target.value); setTypedError(""); }}
                aria-invalid={!!typedError} aria-describedby={typedError ? "codigo-erro" : undefined} />
              <Button variant="outline" disabled={busy}>
                <ScanBarcode aria-hidden /> {busy ? "Procurando…" : "Procurar"}
              </Button>
            </div>
            {typedError && <p id="codigo-erro" className="text-destructive text-sm mt-1">{typedError}</p>}
          </form>
        </Card>
      )}
    </>
  );
}
