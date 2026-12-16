"use client";
import { useState } from "react";
import { api } from "@/shared/api/client";
import { type Page } from "@/shared/api/types";
import { Card } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Field } from "@/shared/components/fields";
import { ErrorMessage, ListSkeleton } from "@/shared/components/feedback";
import { HowItWorks } from "@/shared/components/how-it-works";
import { useApi } from "@/shared/hooks/use-api";
import { dia } from "@/features/marketplaces/lib";
import { type ChannelSettings } from "@/features/marketplaces/types";
import { type CashCategory } from "@/features/finance/types";

/* Recargas de Ads no Caixa (spec 063): qual categoria guarda as recargas e se a Shopee tira uma parte de cada pedido. */
export function RechargeSettings({ settings, onSaved }: {
  settings: { data: ChannelSettings | null; error: string };
  onSaved: () => void;
}) {
  const categories = useApi<Page<CashCategory>>("cash-categories");
  const data = settings.data;
  return (
    <Card>
      <h2>Recargas de Ads no Caixa</h2>
      <ErrorMessage message={settings.error || categories.error} />
      {!data || !categories.data ? <ListSkeleton rows={2} /> : (
        <SettingsForm key={`${data.ads_category}-${data.ads_percent}`} data={data} onSaved={onSaved}
          categories={categories.data.results.filter((c) => !c.is_system && c.direction !== "in" && (c.active || c.id === data.ads_category))} />
      )}
    </Card>
  );
}

function SettingsForm({ data, categories, onSaved }: {
  data: ChannelSettings; categories: CashCategory[]; onSaved: () => void;
}) {
  // a sugestão não vem escolhida: salvar só o percentual não pode trocar a despesa do Resultado
  const [category, setCategory] = useState(data.ads_category ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const suggested = data.ads_category ? undefined : categories.find((c) => c.id === data.suggested_category);
  return (
    <form onSubmit={async (e) => {
      e.preventDefault();
      const fields = new FormData(e.currentTarget);
      setBusy(true); setError(""); setNotice("");
      try {
        await api("marketplace/settings?channel=shopee", {
          method: "PATCH",
          body: JSON.stringify({ ads_category: category || null, ads_percent: fields.get("ads_percent") || "0" }),
        });
        setNotice("Salvo.");
        onSaved();
      } catch (err) { setError((err as Error).message); }
      finally { setBusy(false); }
    }}>
      <p className="text-sm max-w-[65ch]">
        {data.ads_category ? (
          <>As recargas são da categoria <strong>{data.ads_category_name}</strong>. Elas continuam saindo do saldo do Caixa, e no
            Resultado do negócio entra o gasto real dos relatórios.</>
        ) : (
          <>Hoje a recarga conta como despesa no Resultado do negócio. Ao escolher a categoria dela, o Resultado passa a usar o
            <strong> gasto real</strong> dos relatórios no lugar. Nenhum lançamento muda, nem o saldo do Caixa.</>
        )}
      </p>
      <HowItWorks title="Como lançar recarga daqui para a frente">
        <p>O balanço traz as recargas pagas com o saldo da Shopee, e o Confirmar tudo lança as que faltam no Caixa. Se preferir, lance à
          mão na categoria escolhida: o sistema reconhece e não repete. Recarga paga por fora do saldo só aparece no extrato de Ads.</p>
        <p>Não lance o gasto do dia a dia dos anúncios: ele vem dos relatórios. O crédito que sobra aparece em Ads e lucro.</p>
        <p>Recarga automática tirada do pedido também não vai para o Caixa: ela fica no pedido, porque esse dinheiro nunca entrou.</p>
      </HowItWorks>
      <div className="grid sm:grid-cols-2 gap-4 my-4">
        <div>
          <label htmlFor="ads-category">Categoria das recargas</label>
          <select id="ads-category" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Nenhuma (o Resultado usa as recargas)</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {suggested && category !== suggested.id && (
            <Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => setCategory(suggested.id)}>
              Usar {suggested.name}
            </Button>
          )}
          {suggested && category === suggested.id && (
            <p className="text-sm text-muted-foreground mt-1">Salve para valer.</p>
          )}
        </div>
        <div>
          <Field name="ads_percent" label="A Shopee tira quanto de cada pedido novo para Ads? (%)" type="number"
            min="0" max="30" step="0.01" required value={Number(data.ads_percent)} aria-describedby="ads-percent-ajuda" />
          <p id="ads-percent-ajuda" className="text-sm text-muted-foreground mt-1">
            Use 0 se a recarga automática está desligada na Shopee. Vale só para os próximos pedidos criados aqui.
          </p>
        </div>
      </div>
      {data.counting_from && (
        <p className="text-sm text-muted-foreground mb-4">
          A conta começa em <strong>{dia(data.counting_from)}</strong>, dia do seu primeiro pedido da Shopee cadastrado.
        </p>
      )}
      <ErrorMessage message={error} />
      <div className="flex flex-wrap items-center gap-3">
        <Button disabled={busy} variant="outline">{busy ? "Salvando…" : "Salvar"}</Button>
        <p role="status" className="text-sm">{notice}</p>
      </div>
    </form>
  );
}
