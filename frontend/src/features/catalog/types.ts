/* Tipos do catálogo, no formato da API (valores decimais chegam como texto). */
export type PrintingFilament = {
  filament: string;
  filament_name: string;
  material: string;
  color: string;
  grams: string;
  roll_price: string;
  roll_weight_g: string;
  price_per_kg: string;
  price_outdated: boolean;
};
/* Componente que vai dentro da peça 3D (spec 041): o custo foi copiado do insumo quando a linha foi salva. */
export type PrintingComponent = {
  supply: string;
  supply_name: string;
  unit: string;
  quantity: number;
  unit_cost: string;
  price_outdated: boolean;
};
export type Printing = {
  filament_price_kg: string;
  weight_g: string;
  power_w: string;
  hours: number;
  minutes: number;
  energy_price_kwh: string;
  labor_cost: string;
  fixed_cost: string;
  markup_percent: string;
  filaments?: PrintingFilament[];
  components?: PrintingComponent[];
};
export type Category = {
  id: string;
  name: string;
  uses_printing_profile: boolean;
  active: boolean;
  products_count: number;
  created_at: string;
};
export type KitPart = {
  part: string;
  part_name: string;
  part_sku: string;
  quantity: number;
  part_quantity: number;
  part_cost: string;
};
export type Product = {
  id: string;
  sku: string;
  gtin: string | null;
  name: string;
  category: string;
  category_name: string;
  brand: string;
  model: string;
  weight_g: string | null;
  cost_price: string;
  stock_value: string;
  average_cost: string;
  sale_price: string;
  description: string;
  active: boolean;
  quantity: number;
  printing: Printing | null;
  /* embalagem padrão: insumos sugeridos na venda, por unidade vendida (spec 040) */
  default_supplies?: { supply: string; supply_name: string; quantity: number }[];
  /* kit (spec 069): não tem estoque próprio; `quantity` é quantos dá para montar e `average_cost` a soma das peças */
  is_kit?: boolean;
  kit_parts?: KitPart[];
  /* primeira foto, para a miniatura da lista (spec 052) */
  cover_image?: string | null;
  /* margem antes de taxas, em % com uma casa ("48.6"); sem preço, null (spec 054) */
  margin?: string | null;
  /* unidades vendidas nos últimos 60 dias e dias que o saldo dura nesse ritmo (spec 054) */
  sold_60d?: number;
  days_left?: number | null;
};
