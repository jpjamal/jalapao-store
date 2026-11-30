"use client";
import { useId, useState } from "react";
import { Card } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";

/* Moldura de cada gráfico do painel (spec 045): título, subtítulo (métrica, unidade, período), texto alternativo
   com a conclusão (lido por leitor de tela) e "Ver como tabela", que mostra os mesmos números. Sem dado, mostra o
   aviso em vez de eixo vazio. */
export function ChartCard({
  title,
  subtitle,
  summary,
  empty,
  footnote,
  table,
  children,
}: {
  title: string;
  subtitle: string;
  /* conclusão principal, gerada dos dados */
  summary: string;
  /* texto quando não há dado (ex.: "Nenhuma venda neste período"); nulo quando há */
  empty?: string | null;
  footnote?: string;
  table: React.ReactNode;
  children: React.ReactNode;
}) {
  const [asTable, setAsTable] = useState(false);
  const tableId = useId();
  return (
    <Card className="min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
        <div className="min-w-0">
          <h3 className="text-lg">{title}</h3>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        </div>
        {!empty && (
          <Button type="button" variant="outline" size="sm" aria-expanded={asTable} aria-controls={tableId}
            onClick={() => setAsTable(!asTable)}>
            {asTable ? "Ver como gráfico" : "Ver como tabela"}
          </Button>
        )}
      </div>
      {empty ? (
        <p className="text-muted-foreground py-6">{empty}</p>
      ) : (
        <>
          {/* conclusão para leitor de tela; o desenho em si fica oculto para ele, a tabela tem os números */}
          <p className="sr-only">{summary}</p>
          <div id={tableId}>
            {asTable ? <div className="overflow-auto">{table}</div> : <div aria-hidden="true">{children}</div>}
          </div>
          {footnote && <p className="text-xs text-muted-foreground mt-2">{footnote}</p>}
        </>
      )}
    </Card>
  );
}
