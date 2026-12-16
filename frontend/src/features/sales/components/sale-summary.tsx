import { brl } from "@/shared/lib/format";

/* Resumo do pedido antes de confirmar (spec 048). Os números vêm da prévia da API, com a mesma regra da venda; o
   custo é o custo médio de agora, por isso é estimativa. Avisos não bloqueiam: o dono decide. */
export type SalePreview = {
  gross: string;
  net: string;
  items_cost: string;
  supplies_cost: string;
  profit: string;
  margin: string | null;
  warnings: { product_id: string; code: "preco_zero" | "abaixo_do_custo"; unit_cost: string }[];
};

export function warningText(w: SalePreview["warnings"][number]) {
  return w.code === "preco_zero"
    ? "Preço zero: o pedido não vai gerar receita."
    : `Abaixo do custo (custo ${brl(w.unit_cost)} por unidade).`;
}

export function SaleSummary({
  preview,
  discount,
  fee,
  shipping,
  error,
  loading,
}: {
  preview: SalePreview | null;
  discount: string;
  fee: string;
  shipping: string;
  error: string;
  loading: boolean;
}) {
  const linha = (rotulo: string, valor: string, forte = false) => (
    <div className="contents">
      <dt className={forte ? "font-semibold" : "text-muted-foreground"}>{rotulo}</dt>
      <dd className={`money text-right ${forte ? "font-semibold" : ""}`}>{valor}</dd>
    </div>
  );
  const negativo = preview && Number(preview.profit) < 0;
  return (
    <section aria-labelledby="resumo-pedido" className="border rounded-md p-4 my-5">
      <h3 id="resumo-pedido">Resumo do pedido</h3>
      <div aria-live="polite">
        {error ? (
          <p className="text-sm text-destructive mt-2">{error}</p>
        ) : !preview ? (
          <p className="text-sm text-muted-foreground mt-2">
            {loading ? "Calculando…" : "Escolha os produtos para ver o líquido e o lucro."}
          </p>
        ) : (
          <>
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm mt-2 max-w-md">
              {linha("Bruto", brl(preview.gross))}
              {linha("− Desconto", brl(discount || 0))}
              {linha("− Taxas", brl(fee || 0))}
              {linha("− Frete", brl(shipping || 0))}
              {linha("= Líquido", brl(preview.net), true)}
              {linha("− Custo dos produtos", brl(preview.items_cost))}
              {linha("− Embalagens e insumos", brl(preview.supplies_cost))}
              {linha(
                `= Lucro previsto${preview.margin != null ? ` (margem ${Number(preview.margin).toLocaleString("pt-BR")}%)` : ""}`,
                brl(preview.profit),
                true,
              )}
            </dl>
            {(negativo || preview.warnings.length > 0) && (
              <ul className="mt-3 text-sm space-y-1" role="list">
                {negativo && <li><strong>Lucro negativo:</strong> o pedido sai no prejuízo.</li>}
                {preview.warnings.map((w) => <li key={`${w.product_id}-${w.code}`}>⚠ {warningText(w)}</li>)}
              </ul>
            )}
            <p className="text-xs text-muted-foreground mt-2">
              Estimativa{loading ? " (atualizando…)" : ""}: o custo final é o do momento da confirmação.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
