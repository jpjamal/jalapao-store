"use client";
import { useId, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { intervaloDoPeriodo, iso, PERIODOS_VENDAS } from "@/features/sales/period";

/* Seletor de período do histórico de vendas (spec 058), no jeito do painel: os atalhos filtram na hora; o
   personalizado mostra De e Até, já com as datas do filtro atual, e o filtro anterior vale até o "Aplicar". O período
   fica em `periodo` (só da tela) e as datas em `date_from`/`date_to`, que vão para a API. */
export function SalesPeriod({
  periodo,
  from,
  to,
  onChange,
}: {
  periodo: string;
  from: string;
  to: string;
  onChange: (changes: { periodo: string; date_from: string; date_to: string }) => void;
}) {
  const id = useId();
  const hoje = iso(new Date());
  const [de, setDe] = useState(from);
  const [ate, setAte] = useState(to || hoje);
  return (
    <>
      <div className="min-w-36">
        <label htmlFor={`${id}-periodo`}>Período</label>
        <select id={`${id}-periodo`} value={periodo}
          onChange={(e) => {
            const v = e.target.value;
            if (v === "personalizado") {
              // abre com o filtro de agora e o mantém até o "Aplicar"
              setDe(from);
              setAte(to || hoje);
              onChange({ periodo: v, date_from: from, date_to: to });
            } else {
              onChange({ periodo: v, ...intervaloDoPeriodo(v, new Date()) });
            }
          }}>
          {PERIODOS_VENDAS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>
      {periodo === "personalizado" && (
        <form className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => { e.preventDefault(); onChange({ periodo, date_from: de, date_to: ate }); }}>
          <div>
            <label htmlFor={`${id}-de`}>De</label>
            <Input id={`${id}-de`} type="date" required max={ate || undefined} value={de}
              onChange={(e) => setDe(e.target.value)} />
          </div>
          <div>
            <label htmlFor={`${id}-ate`}>Até</label>
            <Input id={`${id}-ate`} type="date" required min={de || undefined} value={ate}
              onChange={(e) => setAte(e.target.value)} />
          </div>
          <Button type="submit" variant="outline">Aplicar</Button>
        </form>
      )}
    </>
  );
}
