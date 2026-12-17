/* Formato da resposta do painel (spec 045). Dinheiro e percentuais chegam como texto da API. */
export type Certificate = { expires_at: string; days_left: number; alert: boolean } | null;
export type AuthorizationAlert = {
  channel: string;
  channel_label: string;
  name: string;
  days_left: number;
  expires_at: string;
};
export type Metrics = { gross: string; profit: string; count: number; ticket: string; margin: string | null };
export type Named = { id: string; name: string };

export type Dashboard = {
  period: { key: string; start: string; end: string; previous_start: string; previous_end: string };
  metrics: {
    current: Metrics;
    previous: Metrics;
    change: Record<"gross_pct" | "profit_pct" | "count_pct" | "ticket_pct" | "margin_pp", string | null>;
  };
  monthly: { month: string; gross: string; profit: string; partial: boolean }[];
  channels: { channel: string; label: string; gross: string; profit: string; count: number }[];
  top_products: { product_id: string; name: string; quantity: number; gross: string; profit: string }[];
  attention: {
    out_of_stock: { count: number; items: Named[] };
    overdue: { count: number; total: string; days: number };
    supplies_zero: { count: number; items: Named[] };
  };
  today: {
    cash_balance: string;
    receivable: string;
    stock_value: string;
    business_result: string;
    realized_profit: string;
    result_parts: { manual: string; supplies: string; ads: string; ads_free: string };
    has_sales: boolean;
  };
  unclassified_count: number;
  certificate: Certificate;
  authorization_alerts: AuthorizationAlert[];
};

/* períodos do seletor; "personalizado" usa De e Até */
export const PERIODS: [string, string][] = [
  ["mes", "Este mês"],
  ["mes_passado", "Mês passado"],
  ["30d", "Últimos 30 dias"],
  ["ano", "Este ano"],
  ["personalizado", "Personalizado"],
];
