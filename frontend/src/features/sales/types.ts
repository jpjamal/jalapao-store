/* número de série lido na saída (spec 075) */
export type ItemSerial = { id: string; unit: string; serial: string; created_at: string; returned_at: string | null };
export type SaleItem = {
  id: string;
  product: string;
  product_name: string;
  quantity: number;
  unit_price: string;
  serials?: ItemSerial[];
  /* unidades marcadas "sem número de série" */
  serials_skipped?: number;
};
export type Sale = {
  id: string;
  created_at: string;
  updated_at: string;
  /* dia do pedido (spec 042); começa no dia do registro e pode ser corrigido */
  sold_on: string;
  channel: string;
  external_id: string;
  reference: string;
  gross: string;
  discount: string;
  platform_fee: string;
  shipping_cost: string;
  /* recarga automática de Ads que o marketplace tirou do pedido (spec 063): fora do líquido */
  ads_withheld: string;
  net: string;
  /* custo dos produtos, sem as embalagens */
  cost_total: string;
  profit: string;
  /* estimativa (spec 065), só na lista; nulos fora de marketplace, em cancelado ou em mês sem relatório de Ads */
  ads_estimated: string | null;
  profit_after_ads: string | null;
  /* custo dos insumos usados (embalagem, etiqueta…), já descontado do lucro (spec 040) */
  supplies_cost: string;
  status: string;
  received_at: string | null;
  /* dia em que o dinheiro entrou (spec 067) */
  received_on: string | null;
  has_label: boolean;
  label_order_id: string;
  label_filename: string;
  items: SaleItem[];
  supplies?: {
    supply: string;
    supply_name: string;
    requested: number;
    taken: number;
    shortfall: number;
    /* das unidades baixadas, quantas saíram sem custo (spec 040) */
    zero_cost_qty: number;
    unit_cost: string;
    cost_total: string;
  }[];
};

export type SaleLabel = {
  zpl: string;
  source_name: string;
  order_id: string;
  recipient_name: string;
  recipient_city: string;
  recipient_state: string;
  created_at: string;
  updated_at: string;
};

export const channels: Record<string, string> = {
  direct: "Boca a boca", site: "Site Jalapão", mercado_livre: "Mercado Livre", shopee: "Shopee", other: "Outro",
};

/* Venda de marketplace não é salva sem o número do pedido (063-C18); o servidor recusa, a tela só antecipa. */
export const isMarketplace = (channel: string) => channel === "shopee" || channel === "mercado_livre";
export const referenceLabel = (channel: string) =>
  isMarketplace(channel) ? "Número do pedido" : "Referência (opcional)";
