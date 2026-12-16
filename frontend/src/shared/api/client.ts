/* Cliente da API: todas as chamadas passam pelo BFF (app/api/[...path]/route.ts), que guarda
   o JWT em cookie httpOnly. Erros do backend viram mensagem legível, com o nome do campo em
   português (`labels`). 401 fora do login leva à tela de login. */
export const BASE = "/jalapao-store";
const labels: Record<string, string> = {
  quantity: "Quantidade",
  product: "Produto",
  product_id: "Produto",
  name: "Nome",
  sku: "Código",
  kind: "Tipo",
  category: "Categoria",
  receipt: "Compra",
  supply: "Insumo",
  supplies: "Insumos",
  supply_id: "Insumo",
  material: "Material",
  color: "Cor",
  roll_weight_g: "Peso do rolo",
  roll_price: "Preço do rolo",
  unit: "Unidade",
  is_filament: "Categoria de filamento",
  counts_as_expense: "Conta como despesa",
  counts_in_result: "Conta no resultado",
  filaments: "Filamentos",
  filament: "Filamento",
  grams: "Gramas",
  brand: "Marca",
  model: "Modelo",
  uses_printing_profile: "Usa parâmetros de impressão 3D",
  description: "Descrição",
  cost_price: "Custo",
  sale_price: "Preço",
  printing: "Impressão 3D",
  filament_price_kg: "Filamento",
  weight_g: "Peso",
  power_w: "Potência",
  hours: "Horas",
  minutes: "Minutos",
  energy_price_kwh: "Energia",
  labor_cost: "Mão de obra",
  fixed_cost: "Custo fixo",
  markup_percent: "Acréscimo",
  items: "Itens",
  discount: "Desconto",
  platform_fee: "Taxas",
  shipping_cost: "Frete",
  status: "Situação",
  amount: "Valor",
  direction: "Tipo",
  occurred_on: "Data",
  sold_on: "Data do pedido",
  received_on: "Recebido em",
  received_at: "Recebido em",
  reason: "Motivo",
  delta: "Quantidade",
  username: "Usuário",
  password: "Senha",
  channel: "Canal",
  reference: "Referência",
  zpl: "Etiqueta ZPL",
  label_filename: "Arquivo da etiqueta",
  label_order_id: "Número do pedido da etiqueta",
  label_name: "Destinatário",
  label_city: "Cidade",
  label_state: "Estado",
  source_name: "Arquivo da etiqueta",
  order_id: "Número do pedido",
  idempotency_key: "Identificação da tentativa",
  unit_cost: "Custo unitário",
  supplier: "Fornecedor",
  notes: "Observação",
  integration: "Marketplace",
  category_id: "Categoria",
  q: "Busca",
  gtin: "Código de barras",
  order_ids: "Pedidos",
  days: "Período",
  file: "Arquivo",
  ads_withheld: "Recarga de Ads retida",
  ads_percent: "Recarga automática",
  ads_category: "Categoria das recargas",
  variation: "Variação",
  units: "Unidades por item",
};
function flatten(value: unknown, prefix = ""): string[] {
  if (Array.isArray(value)) return value.flatMap((v) => flatten(v, prefix));
  if (value && typeof value === "object")
    return Object.entries(value).flatMap(([key, v]) =>
      flatten(
        v,
        ["errors", "detail", "non_field_errors"].includes(key)
          ? prefix
          : prefix
            ? `${prefix} / ${labels[key] || key}`
            : labels[key] || key,
      ),
    );
  return [`${prefix ? `${prefix}: ` : ""}${String(value)}`];
}
/* Erro da API (spec 046): `message` é o texto de sempre (bloco do topo); `fields` tem a mensagem de cada campo, com a
   chave da API achatada (`printing.weight_g`, `items.1.quantity`); "" guarda os erros sem campo. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly fields: Record<string, string>,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const GENERAL = ["errors", "detail", "non_field_errors"];

export function fieldErrors(value: unknown, prefix = "", out: Record<string, string> = {}): Record<string, string> {
  const add = (key: string, msg: string) => {
    out[key] = out[key] ? `${out[key]} ${msg}` : msg;
  };
  if (Array.isArray(value)) {
    if (value.every((v) => v === null || typeof v !== "object")) value.forEach((v) => add(prefix, String(v)));
    else value.forEach((v, i) => fieldErrors(v, prefix ? `${prefix}.${i}` : String(i), out));
  } else if (value && typeof value === "object") {
    for (const [key, v] of Object.entries(value))
      fieldErrors(v, GENERAL.includes(key) ? prefix : prefix ? `${prefix}.${key}` : key, out);
  } else if (value !== undefined && value !== null) add(prefix, String(value));
  return out;
}

/* Nome do campo em português, pela última parte da chave (`items.1.quantity` → Quantidade). */
export function fieldLabel(key: string) {
  const last = key.split(".").filter((k) => !/^\d+$/.test(k)).pop() ?? key;
  return labels[last] || last;
}

export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const res = await fetch(`${BASE}/api/${path}`, {
    ...options,
    // arquivo (FormData): quem escreve o Content-Type é o navegador, com o separador das partes
    headers: {
      ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...options.headers,
    },
    cache: "no-store",
  });
  const data = await res
    .json()
    .catch(() => ({ errors: { detail: "Resposta inválida do servidor." } }));
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith("auth/"))
      window.location.assign(`${BASE}/login`);
    throw new ApiError(flatten(data).join("\n"), fieldErrors(data), res.status);
  }
  return data as T;
}
