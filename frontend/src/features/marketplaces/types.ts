/* Formato das respostas de `marketplace/…` (spec 063). Dinheiro e percentuais chegam como texto da API. */
export type OrdersSummary = {
  result: "imported";
  period: [string, string];
  start: string;
  orders: number;
  new: number;
  updated: number;
  unchanged: number;
  before_start: number;
  older: number;
  learned: number;
  /* a partir da spec 064 */
  by_sku?: number;
  problems: string[];
};
export type AdsSummary = {
  result: "imported" | "repeated" | "before_start";
  period: [string, string];
  start: string;
  spend: string;
  listings: number;
  replaced: string[][];
  open_day: string | null;
};
/* Quando foi o último envio de cada tipo (spec 071). */
export type LastImports = Record<"orders" | "balance" | "general" | "detailed" | "statement", string | null>;

type Batch = { id: string; channel: string; kind_label: string; file_name: string; actor_name: string; created_at: string };
export type StatementSummary = {
  result: "imported" | "before_start";
  period: [string, string];
  start: string;
  recharged: string;
  automatic: string;
  free: string;
  spend: string;
  new: number;
  before_start: number;
  problems: string[];
};
/* balanço da conta (spec 067) */
export type BalanceSummary = {
  result: "imported";
  period: [string, string];
  start: string;
  orders: number;
  paid: string;
  recharged: string;
  withdrawn: string;
  new: number;
  problems: string[];
};
export type ImportBatch =
  | (Batch & { kind: "balance"; summary: BalanceSummary })
  | (Batch & { kind: "orders"; summary: OrdersSummary })
  | (Batch & { kind: "general" | "detailed"; summary: AdsSummary })
  | (Batch & { kind: "statement"; summary: StatementSummary });

export type Situation =
  | "new" | "matched" | "different" | "similar" | "cancelled" | "returned"
  | "unmapped" | "no_stock" | "mismatch" | "closed" | "unknown";
export type Action = "create" | "complete" | "ads" | "sheet" | "keep" | "link" | "cancel" | "dismiss";

export type Case = {
  id: string;
  order_id: string;
  ordered_on: string;
  status: string;
  status_label: string;
  situation: Situation;
  actions: Action[];
  /* já vem marcada */
  suggested: Action | null;
  /* só destacada: o dono escolhe */
  hint: Action | null;
  message: string;
  lines: { title: string; variation: string; quantity: number }[];
  products: { name: string; units: number }[];
  gross: string;
  fees: string;
  seller_discount: string;
  return_shipping: string;
  net: string;
  difference: string;
  unusual: boolean;
  sale: {
    id: string; reference: string; sold_on: string; net: string; ads_withheld: string; received: boolean;
  } | null;
};
export type Reconciliation = {
  orders: Case[]; checked: number; unpaid: number; cancelled: number; returned: number;
};
export type Choice = { id: string; action: Action; sale_id?: string };
export type ApplyResult = { applied: number; failed: { order_id: string; message: string }[] };

/* Pagamentos do balanço diante dos pedidos da loja (spec 067) */
export type PaymentAction = "receive" | "fix" | "reopen";
export type PaymentRow = {
  sale: string; order_id: string; action: PaymentAction | ""; sold_on: string; net: string;
  received_on: string | null; paid_on: string | null; paid: string | null; difference: string | null; message: string;
};
export type Payments = {
  until: string | null;
  settled: number;
  receive: PaymentRow[];
  fix: PaymentRow[];
  reopen: PaymentRow[];
  problems: PaymentRow[];
  unknown: { order_id: string; paid_on: string; paid: string; reason: "missing" | "pending" | "cancelled" }[];
};

export type ProductLink = {
  listing_id: string;
  title: string;
  item_id: string;
  variation: string;
  orders: number;
  units: number;
  product_id: string | null;
  product_name: string;
  suggestion_id: string | null;
  suggested_by: "sku" | "name" | "";
  shop_sku: string;
  channel_sku: string;
  sku_status: "ok" | "missing" | "different" | "other_product" | "no_orders" | "";
};

export type ChannelSettings = {
  channel: string;
  counting_from: string | null;
  ads_percent: string;
  ads_category: string | null;
  ads_category_name: string;
  suggested_category: string | null;
};

export type Totals = {
  orders: number;
  units: number;
  gross: string;
  discount: string;
  fees: string;
  shipping: string;
  cost: string;
  supplies: string;
  withheld: string;
  profit_before: string;
  ads: string;
  profit_after: string;
  ads_share: string | null;
  margin_after: string | null;
};
export type AdsMonth = {
  month: string; partial: boolean; estimated: boolean;
  gross: string; profit_before: string; ads: string; profit_after: string;
};
export type ProductResult = {
  name: string;
  products: string[];
  linked: boolean;
  units: number;
  orders: number;
  gross: string;
  profit_before: string;
  ads: string;
  profit_after: string;
  margin_after: string | null;
  ads_per_unit: string | null;
  ads_share: string | null;
  clicks: number;
  impressions: number;
  ads_items: number;
  ads_gmv: string;
  roas: string | null;
};
/* `until`: último dia do extrato usado na conta; sem ele, a conta vem do Caixa e das vendas */
export type Credit = {
  configured: boolean; until: string | null; recharged: string; withheld: string; free: string; spent: string; balance: string;
};
/* recargas pagas do extrato diante do Caixa */
export type Recharges = {
  configured: boolean;
  until: string | null;
  count: number;
  total: string;
  found: number;
  missing: { id: string; day: string; amount: string }[];
  extra: { day: string; amount: string; description: string }[];
};
export type Performance = {
  start: string;
  end: string;
  counting_from: string | null;
  totals: Totals;
  unallocated: string;
  estimated: boolean;
  monthly: AdsMonth[];
  channels: (Totals & { channel: string; label: string })[];
  products: ProductResult[];
  coverage: { gaps: [string, string][]; last_day: string | null; open_days: string[] };
  credit: Credit | null;
};

export type MarketplaceOrder = {
  id: string;
  channel: string;
  order_id: string;
  ordered_on: string;
  status: string;
  status_display: string;
  cancel_reason: string;
  lines: { title: string; variation: string; quantity: number }[];
  gross: string;
  seller_discount: string;
  commission: string;
  service_fee: string;
  transaction_fee: string;
  fees: string;
  return_shipping: string;
  net: string;
  sale: string | null;
  sold_on: string | null;
  sale_status: string | null;
  sale_net: string | null;
  profit: string | null;
  ads_withheld: string | null;
  /* nulos: sem relatório de Ads do mês (spec 065) */
  ads_estimated: string | null;
  profit_after_ads: string | null;
};

/* marketplaces em que a loja vende; hoje só a Shopee tem importação */
export const MARKETPLACES: [string, string][] = [["shopee", "Shopee"], ["mercado_livre", "Mercado Livre"]];
