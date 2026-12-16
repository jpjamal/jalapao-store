"use client";
import { type Page } from "@/shared/api/types";
import { Card } from "@/shared/ui/card";
import { Empty, ErrorMessage, ListSkeleton } from "@/shared/components/feedback";
import { Pagination } from "@/shared/components/pagination";
import { batchLines } from "@/features/marketplaces/lib";
import { type ImportBatch } from "@/features/marketplaces/types";

/* Arquivos já enviados (spec 063): o que cada um trouxe, quem enviou e quando. O arquivo em si não é guardado. */
export function ImportHistory({ data, error, page, onPage }: {
  data: Page<ImportBatch> | null; error: string; page: number; onPage: (page: number) => void;
}) {
  return (
    <Card>
      <h2>Arquivos enviados</h2>
      <ErrorMessage message={error} />
      {!data ? !error && <ListSkeleton rows={3} /> : !data.results.length ? (
        <Empty>Nenhum arquivo enviado ainda.</Empty>
      ) : (
        <>
          <div className="overflow-auto">
            <table className="data-table">
              <thead><tr><th>Arquivo</th><th>O que trouxe</th><th>Enviado</th></tr></thead>
              <tbody>
                {data.results.map((b) => (
                  <tr key={b.id}>
                    <td data-role="title">
                      {b.kind_label}
                      <p className="text-xs text-muted-foreground font-normal break-all">{b.file_name}</p>
                    </td>
                    <td className="text-sm">
                      <div>{batchLines(b).map((line) => <p key={line}>{line}</p>)}</div>
                    </td>
                    <td data-label="Enviado" className="text-sm whitespace-nowrap">
                      {new Date(b.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                      {b.actor_name && ` · ${b.actor_name}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination count={data.count} noun={["arquivo", "arquivos"]} page={page} hasNext={!!data.next} onPage={onPage} />
        </>
      )}
    </Card>
  );
}
