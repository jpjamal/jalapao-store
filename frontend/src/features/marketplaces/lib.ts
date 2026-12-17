/* Regras de apresentação das telas Importações e Ads e lucro (spec 063). As contas vêm prontas da API. */
import { brl } from "@/shared/lib/format";
import { type CompositionPart } from "@/shared/lib/composition";
import {
  type Action, type ApplyResult, type Case, type Choice, type ImportBatch, type LastImports, type Performance, type ProductResult,
  type ProductLink, type Situation, type Totals,
} from "@/features/marketplaces/types";

/* "01/11/2026" a partir de "2026-11-01" */
export const dia = (iso: string) => iso.split("-").reverse().join("/");
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const percent = (v: string | null) =>
  v == null ? "—" : `${Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
/* valor que pode faltar: traço, nunca zero */
export const brlOu = (v: string | null) => (v == null ? "—" : brl(v));

/* O que aconteceu com um arquivo enviado, em frases curtas. */
/* "Último envio: 17/12 às 09:41" do tipo mais recente entre `kinds` (spec 071); vazio enquanto carrega. */
export function lastSent(data: LastImports | null | undefined, kinds: (keyof LastImports)[]): string {
  if (!data) return "";
  const dates = kinds.map((k) => data[k]).filter((d): d is string => !!d).sort();
  if (!dates.length) return "Nenhum envio ainda";
  const at = new Date(dates[dates.length - 1]);
  const day = at.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const time = at.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return `Último envio: ${day} às ${time}`;
}

export function batchLines(batch: ImportBatch): string[] {
  const period = `${dia(batch.summary.period[0])} a ${dia(batch.summary.period[1])}`;
  if (batch.kind === "orders") {
    const s = batch.summary;
    const changes = [
      s.new ? plural(s.new, "pedido novo", "pedidos novos") : "",
      s.updated ? plural(s.updated, "atualizado", "atualizados") : "",
      s.unchanged ? `${s.unchanged} sem mudança` : "",
    ].filter(Boolean).join(", ");
    return [
      `${period}: ${changes || "nenhum pedido para guardar"}.`,
      s.before_start
        ? `${plural(s.before_start, "pedido", "pedidos")} de antes de ${dia(s.start)} ${s.before_start === 1 ? "ficou" : "ficaram"} de fora.`
        : "",
      s.older ? `${plural(s.older, "pedido ignorado", "pedidos ignorados")}: a situação aqui é mais nova que a do arquivo.` : "",
      s.learned ? `${plural(s.learned, "produto reconhecido", "produtos reconhecidos")} pelos pedidos já cadastrados.` : "",
      s.by_sku ? `${plural(s.by_sku, "produto reconhecido", "produtos reconhecidos")} pelo SKU do anúncio.` : "",
      ...s.problems,
    ].filter(Boolean);
  }
  if (batch.kind === "balance") {
    const s = batch.summary;
    return [
      `${period}: ${brl(s.paid)} de ${plural(s.orders, "pedido pago", "pedidos pagos")} e ${brl(s.recharged)} de recargas de Ads.`,
      Number(s.withdrawn) ? `${brl(s.withdrawn)} de saque. Não muda o Caixa: é o mesmo dinheiro indo para o banco.` : "",
      s.new ? "" : "Nada novo: tudo já tinha sido enviado.",
      ...s.problems,
    ].filter(Boolean);
  }
  if (batch.kind === "statement") {
    const s = batch.summary;
    if (s.result === "before_start") return [`${period}: anterior a ${dia(s.start)}, então não entra na conta.`];
    return [
      `${period}: ${brl(s.recharged)} de recargas pagas, ${brl(s.automatic)} de recarga automática, ${brl(s.free)} de crédito grátis e ${brl(s.spend)} de gasto.`,
      s.before_start ? `O que é de antes de ${dia(s.start)} ficou de fora.` : "",
      s.new ? "" : "Nenhum crédito novo: tudo já tinha sido enviado.",
      ...s.problems,
    ].filter(Boolean);
  }
  const s = batch.summary;
  if (s.result === "before_start") return [`${period}: anterior a ${dia(s.start)}, então não entra na conta.`];
  if (s.result === "repeated") return [`${period}: este arquivo já tinha sido enviado. Nada mudou.`];
  return [
    `${period}: ${brl(s.spend)} de gasto em ${plural(s.listings, "anúncio", "anúncios")}.`,
    s.replaced.length ? "Substituiu o relatório anterior do mesmo período." : "",
    s.open_day
      ? `O dia ${dia(s.open_day)} ainda não tinha terminado quando o arquivo foi gerado. Exporte de novo amanhã para fechar esse dia.`
      : "",
  ].filter(Boolean);
}

/* SKU da loja no anúncio (spec 064): o que precisa ser acertado na Shopee, do mais grave para o menos. */
const SKU_ORDER = ["other_product", "different", "missing", "no_orders"];
export const skuToFix = (links: ProductLink[]) =>
  links.filter((l) => SKU_ORDER.includes(l.sku_status))
    .sort((a, b) => SKU_ORDER.indexOf(a.sku_status) - SKU_ORDER.indexOf(b.sku_status));

export function skuNote(l: ProductLink): string {
  if (l.sku_status === "other_product") return `Na Shopee está “${l.channel_sku}”, que é de outro produto da loja.`;
  if (l.sku_status === "different") return `Na Shopee está “${l.channel_sku}”.`;
  if (l.sku_status === "missing") return "Sem SKU na Shopee no último pedido.";
  return "Ainda sem pedido para conferir o SKU.";
}

/* De onde veio o produto já preenchido na pergunta. */
export function suggestionNote(l: ProductLink): string {
  if (l.suggested_by === "sku") return "Veio do SKU. Diga quantas peças saem por item.";
  return l.suggested_by === "name" ? "Sugerido pelo nome. Confira." : "";
}

/* Conferência: a ordem dos grupos é a ordem em que o dono resolve. */
export const SITUATIONS: { key: Situation; title: string; help: string }[] = [
  { key: "new", title: "Pedidos novos", help: "Entram na sua loja a receber, com a taxa real, e baixam o estoque e a embalagem." },
  { key: "different", title: "Já cadastrados, com valor diferente", help: "O líquido da planilha não é o que você digitou. Escolha o que vale em cada um." },
  { key: "similar", title: "Parecem um pedido sem número", help: "Na sua loja há um pedido da Shopee sem número, com o mesmo produto e data próxima. É o mesmo?" },
  { key: "no_stock", title: "Sem estoque", help: "Dê entrada no produto e volte aqui." },
  { key: "unmapped", title: "Produto não identificado", help: "Diga qual é o produto, acima." },
  { key: "mismatch", title: "Produtos diferentes na sua loja", help: "Corrija em Pedidos, ou troque o produto do anúncio aqui." },
  { key: "cancelled", title: "Cancelados na Shopee", help: "Na sua loja continuam confirmados. Cancelar devolve o estoque." },
  { key: "returned", title: "Devolvidos", help: "Cancele na sua loja se a peça voltou para o estoque." },
  { key: "closed", title: "Cancelados ou excluídos na sua loja", help: "O pedido continua valendo na Shopee." },
  { key: "unknown", title: "Situação não reconhecida", help: "A Shopee mandou uma situação que o sistema não conhece." },
  { key: "matched", title: "Já cadastrados, com o mesmo valor", help: "Completa o pedido da sua loja com o preço cheio e as taxas. Líquido, lucro, estoque e caixa não mudam." },
];

export const ACTION_LABELS: Record<Action, string> = {
  create: "Criar na sua loja",
  complete: "Completar na sua loja",
  ads: "É recarga de Ads: manter o meu líquido",
  sheet: "Usar o líquido da planilha",
  keep: "Manter o meu líquido e somar na taxa",
  link: "É este: ligar",
  cancel: "Cancelar na sua loja",
  dismiss: "Deixar como está e não avisar mais",
};
/* criar, quando existe um pedido parecido, precisa dizer que são dois */
export const actionLabel = (c: Case, action: Action) =>
  action === "create" && c.situation === "similar" ? "É outro: criar um novo" : ACTION_LABELS[action];

export type Choices = Record<string, Action | "">;
export const choiceOf = (choices: Choices, c: Case): Action | "" => choices[c.id] ?? c.suggested ?? "";

/* O que vai ser aplicado, cancelamentos primeiro e depois do pedido mais antigo para o mais novo. O servidor recebe em
   partes: com muitos pedidos, uma chamada só passaria do tempo limite. */
export function toApply(orders: Case[], choices: Choices): Choice[] {
  return orders
    .map((c) => ({ c, action: choiceOf(choices, c) }))
    .filter((x): x is { c: Case; action: Action } => !!x.action && x.c.actions.includes(x.action))
    .sort((a, b) => Number(b.action === "cancel") - Number(a.action === "cancel"))
    .map(({ c, action }) => ({
      // a venda que a tela mostrou: o servidor só cria outra se a pergunta foi sobre ela
      id: c.id, action, ...(c.situation === "similar" && c.sale ? { sale_id: c.sale.id } : {}),
    }));
}

export const CHUNK = 20;
export function chunks<T>(items: T[], size = CHUNK): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));
}

/* Efeito do que está marcado, para a janela de confirmação. */
export function effects(orders: Case[], choices: Choices): string[] {
  const by = (action: Action) => orders.filter((c) => choiceOf(choices, c) === action);
  const sheet = by("sheet");
  const cash = sheet.filter((c) => c.sale?.received).reduce((t, c) => t + Number(c.difference), 0);
  const n = (action: Action) => by(action).length;
  const kept = n("complete") + n("ads") + n("keep");
  return [
    n("create") ? `${plural(n("create"), "pedido novo", "pedidos novos")}, a receber. O estoque e a embalagem baixam.` : "",
    kept ? `${plural(kept, "pedido completado", "pedidos completados")} com preço cheio e taxas. Líquido, estoque e caixa não mudam.` : "",
    sheet.length
      ? `${plural(sheet.length, "pedido passa", "pedidos passam")} a ter o líquido da planilha.${
        Math.abs(cash) >= 0.005 ? ` No Caixa ${cash > 0 ? "entram" : "saem"} ${brl(Math.abs(cash))}, dos que já foram recebidos.` : ""}`
      : "",
    n("link") ? `${plural(n("link"), "pedido ligado", "pedidos ligados")} ao número da Shopee.` : "",
    n("cancel") ? `${plural(n("cancel"), "pedido cancelado", "pedidos cancelados")}. O estoque volta e o que já foi recebido sai do Caixa.` : "",
    n("dismiss") ? `${plural(n("dismiss"), "pedido deixa", "pedidos deixam")} de aparecer aqui.` : "",
  ].filter(Boolean);
}

export const sumAmounts = (rows: { amount: string }[]) => rows.reduce((t, r) => t + Math.round(Number(r.amount) * 100), 0) / 100;

export const sumResults = (a: ApplyResult, b: ApplyResult): ApplyResult => ({
  applied: a.applied + b.applied, failed: [...a.failed, ...b.failed],
});

/* Para onde foi o faturamento; a parte zerada some. Com prejuízo, o resultado vai para depois da marca do preço. */
export function moneyParts(t: Totals): CompositionPart[] {
  const after = Number(t.profit_after);
  const parts: CompositionPart[] = [
    { label: "Custo dos produtos", value: Number(t.cost), kind: "cost" },
    { label: "Taxas do marketplace", value: Number(t.fees), kind: "fee" },
    { label: "Ads", value: Number(t.ads), kind: "fee" },
    { label: "Embalagens e insumos", value: Number(t.supplies), kind: "fee" },
    { label: "Frete pago pela loja", value: Number(t.shipping), kind: "fee" },
    { label: "Descontos da loja", value: Number(t.discount), kind: "fee" },
    { label: after < 0 ? "Prejuízo" : "Lucro depois dos Ads", value: Math.abs(after), kind: after < 0 ? "loss" : "profit" },
  ];
  return parts.filter((p) => p.value > 0);
}

/* produtos do mesmo anúncio (cores) ficam numa linha só: a Shopee informa o gasto do anúncio, não de cada cor */
export const productLabel = (p: ProductResult) =>
  p.products.length > 1 ? `${p.name} e mais ${p.products.length - 1}` : p.name;

/* Textos alternativos dos gráficos, com a conclusão, gerados dos dados. */
export function adsSummary(products: ProductResult[], total: string): string {
  const top = products.find((p) => Number(p.ads) > 0);
  if (!top) return "Nenhum gasto com Ads neste período.";
  const share = Number(total) > 0 ? ` (${percent(String((Number(top.ads) / Number(total)) * 100))} do total)` : "";
  return `${productLabel(top)} teve o maior gasto com Ads: ${brl(top.ads)}${share}.`;
}
export function profitSummary(products: ProductResult[]): string {
  if (!products.length) return "Nenhum pedido neste período.";
  const best = products.reduce((a, b) => (Number(b.profit_after) > Number(a.profit_after) ? b : a));
  const losses = products.filter((p) => Number(p.profit_after) < 0).length;
  return `${productLabel(best)} deu o maior lucro depois dos Ads: ${brl(best.profit_after)}.${
    losses ? ` ${plural(losses, "anúncio ficou", "anúncios ficaram")} no prejuízo.` : ""}`;
}
export function monthlySummary(monthly: Performance["monthly"]): string {
  if (!monthly.length) return "Nenhum mês para mostrar.";
  return monthly
    .map((m) => `${m.month.split("-").reverse().join("/")}: ${brl(m.ads)} de Ads e ${brl(m.profit_after)} de lucro depois dos Ads`)
    .join("; ") + ".";
}

/* O que falta para a conta do período ficar completa. */
export function coverageWarnings({ coverage, estimated, unallocated, credit, counting_from }: Performance): string[] {
  const gap = ([a, b]: [string, string]) => (a === b ? dia(a) : `${dia(a)} a ${dia(b)}`);
  return [
    counting_from && coverage.gaps.length
      ? `Falta relatório de Ads de ${coverage.gaps.map(gap).join(", ")}. O gasto desses dias não está na conta, e o lucro aparece maior.`
      : "",
    coverage.open_days.length
      ? `O relatório de ${coverage.open_days.map(dia).join(", ")} foi gerado antes de o dia terminar. Exporte de novo para fechar.`
      : "",
    estimated ? "O período corta um relatório no meio. O gasto dessa parte foi dividido por dia e é uma estimativa." : "",
    Math.abs(Number(unallocated)) >= 0.05
      ? `${brl(unallocated)} de Ads não têm anúncio informado. Envie também o relatório “Dados do GMV Max da Loja” do mesmo período.`
      : "",
    credit && !credit.configured
      ? "O Resultado do negócio ainda usa as recargas do Caixa. Escolha a categoria delas em Importações para usar o gasto real."
      : "",
  ].filter(Boolean);
}
