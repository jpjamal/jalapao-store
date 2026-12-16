"use client";
import { useState } from "react";
import { api } from "@/shared/api/client";
import { brl } from "@/shared/lib/format";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { ConfirmDialog } from "@/shared/components/confirm-dialog";
import { dia, plural, sumAmounts } from "@/features/marketplaces/lib";
import { type Recharges } from "@/features/marketplaces/types";

/* Recargas do extrato de Ads que ainda não estão no Caixa (spec 063). Só o botão lança, e o servidor confere de novo: a que já
   está lá não é repetida. */
export function RechargesCard({ data, onLaunched }: { data: Recharges; onLaunched: () => void }) {
  const [skipped, setSkipped] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const chosen = data.missing.filter((r) => !skipped.includes(r.id));
  const total = brl(sumAmounts(chosen));

  async function launch() {
    setBusy(true); setError("");
    try {
      const { created } = await api<{ created: number }>("marketplace/recharges", {
        method: "POST", body: JSON.stringify({ channel: "shopee", recharges: chosen.map((r) => r.id) }),
      });
      setNotice(created ? `${plural(created, "recarga lançada", "recargas lançadas")} no Caixa.` : "Essas recargas já estavam no Caixa.");
      setConfirming(false);
      onLaunched();
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }

  if (!data.until) return null;
  return (
    <Card>
      <h2>Recargas de Ads do extrato</h2>
      <p className="text-sm text-muted-foreground mb-4 max-w-[65ch]">
        {plural(data.count, "recarga paga", "recargas pagas")} até {dia(data.until)}, total de {brl(data.total)}.{" "}
        {!data.configured ? "Escolha abaixo a categoria das recargas para comparar com o Caixa."
          : data.missing.length ? `${data.found} já ${data.found === 1 ? "está" : "estão"} no Caixa.` : "Todas estão no Caixa."}
      </p>
      <p role="status" className="text-sm font-semibold">{notice}</p>
      {data.configured && data.missing.length > 0 && (
        <>
          <fieldset>
            <legend className="font-semibold mb-2">
              {data.missing.length === 1 ? "Falta 1 no Caixa" : `Faltam ${data.missing.length} no Caixa`}
            </legend>
            <ul className="space-y-1">
              {data.missing.map((r) => (
                <li key={r.id}>
                  {/* o `label` global é bloco; a linha flexível fica num elemento de dentro */}
                  <label className="w-fit cursor-pointer">
                    <span className="flex min-h-11 sm:min-h-8 items-center gap-3">
                      <input type="checkbox" checked={!skipped.includes(r.id)}
                        onChange={(e) => setSkipped((all) => (e.target.checked ? all.filter((id) => id !== r.id) : [...all, r.id]))} />
                      <span>{dia(r.day)}</span>
                      <span className="money">{brl(r.amount)}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
          <Button className="mt-3" disabled={!chosen.length} onClick={() => { setError(""); setNotice(""); setConfirming(true); }}>
            Lançar {plural(chosen.length, "recarga", "recargas")} no Caixa
          </Button>
        </>
      )}
      {data.extra.length > 0 && (
        <p className="text-sm text-muted-foreground mt-4 max-w-[65ch]">
          No Caixa, sem recarga igual no extrato: {data.extra.map((r) => `${brl(r.amount)} em ${dia(r.day)}`).join(", ")}. Pode ser uma
          recarga de antes da data inicial, lançada depois. Nada precisa ser feito se ela foi paga.
        </p>
      )}
      <ConfirmDialog open={confirming} title={`Lançar ${plural(chosen.length, "recarga", "recargas")}?`} confirmLabel="Lançar no Caixa"
        busy={busy} error={error} onConfirm={() => void launch()} onCancel={() => setConfirming(false)}>
        <p>O saldo do Caixa diminui {total}, com a data de cada recarga. Lucro real e Resultado do negócio não mudam.</p>
      </ConfirmDialog>
    </Card>
  );
}
