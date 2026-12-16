export type SaleItem = { id: string; product: string; product_name: string; quantity: number; unit_price: string };
export type Sale = {
  id: string;
  created_at: string;
  updated_at: string;
  /* dia em que a venda aconteceu (spec 042); começa no dia do registro e pode ser corrigido */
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
  profit: string;
  /* custo dos insumos usados (embalagem, etiqueta…), já descontado do lucro (spec 040) */
  supplies_cost: string;
  status: string;
  received_at: string | null;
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
