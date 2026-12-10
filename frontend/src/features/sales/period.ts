/* Período do histórico de vendas (spec 058). Os atalhos viram `date_from`/`date_to` no dia local do navegador;
   "Todas" não filtra e "Personalizado" pega as datas do formulário. */

export const PERIODOS_VENDAS: [string, string][] = [
  ["", "Todas"],
  ["mes", "Este mês"],
  ["mes_passado", "Mês passado"],
  ["personalizado", "Personalizado"],
];

export const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function intervaloDoPeriodo(periodo: string, hoje: Date): { date_from: string; date_to: string } {
  const ano = hoje.getFullYear();
  const mes = hoje.getMonth();
  if (periodo === "mes") return { date_from: iso(new Date(ano, mes, 1)), date_to: iso(hoje) };
  // new Date(ano, mes, 0) é o último dia do mês anterior; em janeiro, Date vira o ano sozinho
  if (periodo === "mes_passado") return { date_from: iso(new Date(ano, mes - 1, 1)), date_to: iso(new Date(ano, mes, 0)) };
  return { date_from: "", date_to: "" };
}
