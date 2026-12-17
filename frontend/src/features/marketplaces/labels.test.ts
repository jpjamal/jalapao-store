import { describe, expect, it } from "vitest";
import { matchOrder, readZip, splitLabels } from "@/features/marketplaces/labels";

/* Etiqueta sintética no formato da Shopee: gráfico, bloco que imprime e bloco que apaga. */
const label = (n: number) => `~DGR:DEMO.GRF,4,1,${String(n).repeat(8)}^XA^FO0,0^XGR:DEMO.GRF,1,1^FS^PQ1^XZ^XA^IDR:DEMO.GRF^XZ`;

async function deflate(data: Uint8Array) {
  const stream = new Response(data as BodyInit).body!.pipeThrough(new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/* Zip mínimo, com um arquivo guardado (0) ou comprimido (8). CRC zerado: o leitor não confere. */
async function zip(files: { name: string; text: string; method?: 0 | 8 }[]) {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const raw = enc.encode(f.text);
    const data = f.method === 8 ? await deflate(raw) : raw;
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(8, f.method ?? 0, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, raw.length, true);
    local.setUint16(26, name.length, true);
    parts.push(new Uint8Array(local.buffer), name, data);
    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(10, f.method ?? 0, true);
    entry.setUint32(20, data.length, true);
    entry.setUint32(24, raw.length, true);
    entry.setUint16(28, name.length, true);
    entry.setUint32(42, offset, true);
    central.push(new Uint8Array(entry.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const size = central.reduce((s, c) => s + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
  all.reduce((at, p) => (out.set(p, at), at + p.length), 0);
  return out.buffer;
}

describe("splitLabels (071-C4)", () => {
  it("separa uma etiqueta por pedido, com o bloco que apaga o gráfico", () => {
    const parts = splitLabels(`${label(1)}\n${label(2)}\n${label(3)}`);
    expect(parts).toHaveLength(3);
    expect(parts[1]).toBe(label(2));
  });

  it("ZPL de texto: cada ^XA…^XZ com conteúdo", () => {
    expect(splitLabels("^XA^FDum^FS^XZ^XA^FDdois^FS^XZ")).toEqual(["^XA^FDum^FS^XZ", "^XA^FDdois^FS^XZ"]);
  });

  it("vazio não tem etiqueta", () => {
    expect(splitLabels("  ")).toEqual([]);
  });
});

describe("readZip (071-C4)", () => {
  it("abre o .txt guardado e o comprimido, e ignora o resto", async () => {
    const files = await readZip(await zip([
      { name: "thermal_zpl_shipping_label.txt", text: label(1) },
      { name: "outra/segunda.txt", text: label(2), method: 8 },
      { name: "leia.pdf", text: "%PDF" },
    ]));
    expect(files).toEqual([
      { name: "thermal_zpl_shipping_label.txt", text: label(1) },
      { name: "segunda.txt", text: label(2) },
    ]);
  });

  it("recusa o que não é zip e zip sem etiqueta", async () => {
    await expect(readZip(new TextEncoder().encode("não é zip").buffer as ArrayBuffer)).rejects.toThrow("zip válido");
    await expect(readZip(await zip([{ name: "a.pdf", text: "x" }]))).rejects.toThrow("nenhum arquivo .txt");
  });
});

describe("matchOrder (072-C1, C2)", () => {
  it("acha o pedido mesmo com S no lugar de 5", () => {
    expect(matchOrder("2612186F9QSCWT", ["2612170ABCDEFG", "2612186F9Q5CWT"])).toBe("2612186F9Q5CWT");
  });
  it("o exato vence o parecido", () => {
    expect(matchOrder("2612186F9QSCWT", ["2612186F9Q5CWT", "2612186F9QSCWT"])).toBe("2612186F9QSCWT");
  });
  it("dois parecidos ou nenhum: não escolhe", () => {
    expect(matchOrder("2612100ABCDE52", ["26121O0ABCDE5Z", "2612100ABCDES2"])).toBeNull();
    expect(matchOrder("2612179ZZZZZZX", ["2612170ABCDEFG"])).toBeNull();
    expect(matchOrder("", ["2612170ABCDEFG"])).toBeNull();
  });
});
