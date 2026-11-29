"use client";
import { useState } from "react";
import { Input } from "@/shared/ui/input";
import { Button } from "@/shared/ui/button";
import { PERIODS } from "@/features/dashboard/types";

/* Seletor do período do painel (spec 045). Os atalhos mudam na hora; o personalizado só aplica com De e Até.
   Quem guarda o período é a URL (a página lê e grava `?periodo=` ou `?de=&ate=`). */
export function PeriodPicker({
  periodo,
  de,
  ate,
  onChange,
}: {
  periodo: string;
  de: string;
  ate: string;
  onChange: (next: { periodo: string; de?: string; ate?: string }) => void;
}) {
  const hoje = new Date().toLocaleDateString("en-CA");
  const [custom, setCustom] = useState(periodo === "personalizado");
  const [from, setFrom] = useState(de);
  const [to, setTo] = useState(ate || hoje);
  return (
    <div className="flex flex-wrap items-end gap-3 mb-4">
      <div>
        <label htmlFor="periodo">Período</label>
        <select id="periodo" value={custom ? "personalizado" : periodo}
          onChange={(e) => {
            const v = e.target.value;
            setCustom(v === "personalizado");
            if (v !== "personalizado") onChange({ periodo: v });
          }}>
          {PERIODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>
      {custom && (
        <form className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => { e.preventDefault(); onChange({ periodo: "personalizado", de: from, ate: to }); }}>
          <div>
            <label htmlFor="periodo-de">De</label>
            <Input id="periodo-de" type="date" required max={to || hoje} value={from}
              onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <label htmlFor="periodo-ate">Até</label>
            <Input id="periodo-ate" type="date" required min={from} max={hoje} value={to}
              onChange={(e) => setTo(e.target.value)} />
          </div>
          <Button type="submit" variant="outline">Aplicar</Button>
        </form>
      )}
    </div>
  );
}
