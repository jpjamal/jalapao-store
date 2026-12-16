import { brl } from "@/shared/lib/format";
import { KpiCard } from "@/features/dashboard/components/kpi-card";
import { monthLabel } from "@/features/dashboard/lib";
import { type CashBalance } from "@/features/finance/types";

/* Saldo no topo do Caixa (spec 066). É o número da Visão geral; busca e filtros da lista não mexem nele. */
export function BalanceCards({ data }: { data: CashBalance }) {
  const month = monthLabel(data.month);
  return (
    <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 mb-5">
      <div className="col-span-full lg:col-span-1 *:h-full">
        <KpiCard title="Saldo de hoje" value={brl(data.balance)}
          variation={`Entraram ${brl(data.in_total)} e saíram ${brl(data.out_total)} desde o início`}
          support={Number(data.balance) < 0 ? "Negativo: saiu mais do que entrou. Veja se falta lançar alguma entrada." : undefined} />
      </div>
      <KpiCard title="Entrou no mês" value={brl(data.month_in)} variation={month} />
      <KpiCard title="Saiu no mês" value={brl(data.month_out)} variation={month} />
    </div>
  );
}
