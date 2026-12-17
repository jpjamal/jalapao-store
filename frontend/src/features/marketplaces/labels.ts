/* Etiquetas em lote (spec 071): o zip da Shopee (Envio em massa → Gerar Documentos) é aberto no navegador, e o `.txt` de ZPL
   é separado em uma etiqueta por pedido. Nada disso sai do computador; só o desenho da etiqueta vai ao Labelary, como hoje. */

export type LabelFile = { name: string; text: string };

const MAX_ZIP = 20 * 1024 * 1024;
const MAX_FILES = 200;

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Response(data as BodyInit).body!.pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/* Os `.txt` de dentro do zip. Lê o diretório central (tamanhos confiáveis) e cada arquivo pelo cabeçalho local. */
export async function readZip(buffer: ArrayBuffer): Promise<LabelFile[]> {
  if (buffer.byteLength > MAX_ZIP) throw new Error("O zip passa de 20 MB.");
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  let end = -1;
  for (let i = buffer.byteLength - 22; i >= Math.max(0, buffer.byteLength - 22 - 65535); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new Error("Este arquivo não é um zip válido.");
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  if (count > MAX_FILES) throw new Error("O zip tem arquivos demais.");
  const decoder = new TextDecoder();
  const files: LabelFile[] = [];
  let total = 0;
  for (let n = 0; n < count; n++) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error("Este arquivo não é um zip válido.");
    const method = view.getUint16(at + 10, true);
    const packed = view.getUint32(at + 20, true);
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const extra = view.getUint16(at + 30, true);
    const comment = view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + extra + comment;
    if (!/\.txt$/i.test(name) || name.endsWith("/")) continue;
    total += size;
    if (total > MAX_ZIP) throw new Error("O conteúdo do zip passa de 20 MB.");
    if (view.getUint32(local, true) !== 0x04034b50) throw new Error("Este arquivo não é um zip válido.");
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const raw = bytes.subarray(start, start + packed);
    if (method !== 0 && method !== 8) throw new Error(`O arquivo ${name} do zip usa uma compressão desconhecida.`);
    const data = method === 0 ? raw : await inflate(raw);
    files.push({ name: name.split("/").pop() || name, text: decoder.decode(data) });
  }
  if (!files.length) throw new Error("O zip não tem nenhum arquivo .txt de etiqueta.");
  return files;
}

/* Uma etiqueta por pedido. Na da Shopee cada etiqueta é um gráfico (`~DG…`) seguido do bloco que o imprime e do que o apaga
   da memória; sem gráfico, cada `^XA…^XZ` com conteúdo é uma etiqueta. */
export function splitLabels(zpl: string): string[] {
  const text = zpl.trim();
  if (!text) return [];
  const starts = [...text.matchAll(/~DG/gi)].map((m) => m.index ?? 0);
  if (starts.length) {
    return starts
      .map((start, i) => text.slice(start, starts[i + 1] ?? text.length).trim())
      .filter((part) => /\^XA/i.test(part));
  }
  const blocks = text.match(/\^XA[\s\S]*?\^XZ/gi) ?? [];
  return blocks.filter((block) => !/^\^XA\s*(\^ID[^^]*)?\s*\^XZ$/i.test(block));
}

/* Trocas comuns da leitura da etiqueta (spec 072), as mesmas do servidor: S e 5, O e 0, I e L e 1, B e 8, Z e 2. */
const SWAPS: Record<string, string> = { S: "5", O: "0", I: "1", L: "1", B: "8", Z: "2" };
export const readKey = (text: string) => [...text.trim().toUpperCase()].map((c) => SWAPS[c] ?? c).join("");

/* O pedido do número lido: o exato, senão o único que só difere pelas trocas comuns. Dois parecidos: nenhum. */
export function matchOrder(read: string, orders: string[]): string | null {
  const number = read.trim().toUpperCase();
  if (!number) return null;
  const exact = orders.filter((o) => o.trim().toUpperCase() === number);
  if (exact.length) return exact.length === 1 ? exact[0] : null;
  const similar = orders.filter((o) => readKey(o) === readKey(number));
  return similar.length === 1 ? similar[0] : null;
}
