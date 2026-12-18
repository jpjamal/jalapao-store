/* Número de série (specs 075 e 076): a mesma regra do servidor (inventory/domain/serials.py), para avisar na hora. */
import { normalizeGtin } from "@/features/inventory/scan";

export const normalizeSerial = (value: string) => value.trim().toUpperCase();

export function serialError(code: string): string | null {
  if (!code) return "Informe o número de série.";
  if (code.length > 64) return "O número de série tem no máximo 64 caracteres.";
  if (/[\u0000-\u001f\u007f]/.test(code)) return "O número de série tem um caractere que não dá para gravar.";
  if (/\s/.test(code)) return "O número de série não pode ter espaço no meio.";
  return null;
}

/** Formatos que o leitor tenta na hora de ler o número de série: os de barras comuns, QR e Data Matrix. */
export const SERIAL_FORMATS = [
  "code_128", "code_39", "code_93", "codabar", "itf", "qr_code", "data_matrix", "ean_13", "ean_8", "upc_a", "upc_e",
];

/** Leitura da câmera que serve como número de série; o código de barras do próprio produto (GTIN), que costuma estar
 *  ao lado, é ignorado (null) para o leitor continuar procurando. */
export function acceptSerial(raw: string, productGtin: string | null | undefined): string | null {
  const code = normalizeSerial(raw);
  if (serialError(code)) return null;
  if (productGtin) {
    const digits = normalizeGtin(code);
    const gtin = normalizeGtin(productGtin);
    if (digits === gtin || `0${digits}` === gtin || digits === `0${gtin}`) return null;
  }
  return code;
}

export const SERIAL_STATUS: Record<string, string> = {
  available: "Na loja",
  sold: "Vendida",
  returned: "Devolvida",
  void: "Entrada cancelada",
};
