/* Regras da tela Escanear (spec 074). A conferência do código é a mesma do servidor (catalog/domain/gtin.py), para não
   consultar nada com leitura errada. */

const TAMANHOS = [8, 12, 13, 14];

/** Tira espaços e hífens que o leitor ou a digitação podem deixar. */
export const normalizeGtin = (value: string) => value.replace(/[\s-]/g, "");

function checkDigit(body: string) {
  let total = 0;
  [...body].reverse().forEach((d, i) => { total += Number(d) * (i % 2 === 0 ? 3 : 1); });
  return (10 - (total % 10)) % 10;
}

/** Mensagem de erro para um código já normalizado, ou null se for válido. */
export function gtinError(code: string): string | null {
  if (!/^\d+$/.test(code)) return "Use apenas números.";
  if (!TAMANHOS.includes(code.length)) return "O código de barras deve ter 8, 12, 13 ou 14 dígitos.";
  if (checkDigit(code.slice(0, -1)) !== Number(code.at(-1))) return "Dígito verificador inválido: confira o código de barras.";
  return null;
}

/** Compra nova a partir da última compra confirmada do produto; sem ela, o custo de referência do cadastro. */
export function purchaseDefaults(
  last: { supplier: string; unit_cost: string } | null | undefined,
  referenceCost: string | null | undefined,
) {
  return { quantity: "1", supplier: last?.supplier ?? "", unit_cost: last?.unit_cost ?? referenceCost ?? "" };
}

/** Formatos do leitor do navegador que são código de produto de varejo. */
export const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e"];

/** UPC-E (8 dígitos comprimidos) vira UPC-A para bater com o cadastro; os outros vêm como estão. */
export function fromDetector(rawValue: string, format: string) {
  const code = normalizeGtin(rawValue);
  if (format !== "upc_e" || code.length !== 8) return code;
  const [s, d1, d2, d3, d4, d5, d6, c] = [...code];
  const meio =
    d6 === "0" || d6 === "1" || d6 === "2" ? `${d1}${d2}${d6}0000${d3}${d4}${d5}`
    : d6 === "3" ? `${d1}${d2}${d3}00000${d4}${d5}`
    : d6 === "4" ? `${d1}${d2}${d3}${d4}00000${d5}`
    : `${d1}${d2}${d3}${d4}${d5}0000${d6}`;
  return `${s}${meio}${c}`;
}
