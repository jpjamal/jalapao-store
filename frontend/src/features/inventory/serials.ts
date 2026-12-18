/* Número de série (specs 075 e 076): a mesma regra do servidor (inventory/domain/serials.py), para avisar na hora. */
import { gtinError, normalizeGtin } from "@/features/inventory/scan";

export const normalizeSerial = (value: string) => value.trim().toUpperCase();

export function serialError(code: string): string | null {
  if (!code) return "Informe o número de série.";
  if (code.length > 64) return "O número de série tem no máximo 64 caracteres.";
  if (/[\u0000-\u001f\u007f]/.test(code)) return "O número de série tem um caractere que não dá para gravar.";
  if (/\s/.test(code)) return "O número de série não pode ter espaço no meio.";
  return null;
}

/** Formatos que o leitor tenta na hora de ler o número de série: QR (etiqueta da loja), Data Matrix e os de barras em
 *  que o S/N costuma vir. EAN e UPC ficam de fora: na caixa eles são o código do produto, não o número da unidade. */
export const SERIAL_FORMATS = ["qr_code", "data_matrix", "code_128", "code_39", "code_93", "codabar", "itf", "aztec", "pdf417"];

/** Leitura da câmera que serve como número de série; null faz o leitor continuar procurando. Ignora: o código do
 *  próprio produto, qualquer código de produto válido (EAN/UPC/GTIN-14 com dígito verificador certo, mesmo vindo em
 *  outro formato, como ITF-14 da caixa de embarque) e link (QR de manual ou de site). Digitado, vale qualquer número. */
export function acceptSerial(raw: string, productGtin: string | null | undefined): string | null {
  const code = normalizeSerial(raw);
  if (serialError(code)) return null;
  if (/^[A-Z][A-Z0-9+.-]*:\/\//.test(code) || code.startsWith("WWW.")) return null;
  if (/^\d+$/.test(code) && [8, 12, 13, 14].includes(code.length) && !gtinError(code)) return null;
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
