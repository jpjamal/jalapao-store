/* Spec 061: folha de etiquetas de QR code do manual. */
import { describe, expect, it } from "vitest";
import QRCode from "qrcode";
import {
  MANUAIS, escapeHtml, folhaHtml, folhaSeriaisHtml, limitar, linkValido, porFolha, qrSvg,
} from "@/features/tools/lib/etiquetas-qr";

const dummy = MANUAIS.find((m) => m.id === "dummy-13")!;

it("061-C1: o Dummy Aranha aponta para o manual no SILO", () => {
  expect(dummy.titulo).toBe("Dummy Aranha");
  expect(dummy.url).toBe("https://jpsys.duckdns.org/manuais/dummy-13.pdf");
});

it("061-C2: o SVG tem um quadrado por módulo escuro do QR e margem de 4 módulos", () => {
  const { modules } = QRCode.create(dummy.url, { errorCorrectionLevel: "M" });
  let escuros = 0;
  for (let i = 0; i < modules.size * modules.size; i++) if (modules.data[i]) escuros++;
  const svg = qrSvg(dummy.url);
  expect(svg).toContain(`viewBox="0 0 ${modules.size + 8} ${modules.size + 8}"`);
  expect(svg.match(/h1v1h-1z/g)).toHaveLength(escuros);
});

it("061-C3: a folha sai com a quantidade pedida e 3 por linha por padrão", () => {
  const html = folhaHtml({ modelo: dummy, colunas: 3, quantidade: 15 });
  expect(html.match(/class="et"/g)).toHaveLength(15);
  expect(html).toContain("grid-template-columns:repeat(3,1fr)");
  expect(html).toContain("size:A4 portrait");
  expect(folhaHtml({ modelo: dummy, colunas: 5, quantidade: 1 })).toContain("repeat(5,1fr)");
  // coluna fora da lista volta para 3; quantidade fica entre 1 e 200
  expect(folhaHtml({ modelo: dummy, colunas: 9, quantidade: 1 })).toContain("repeat(3,1fr)");
  expect(folhaHtml({ modelo: dummy, colunas: 3, quantidade: 999 }).match(/class="et"/g)).toHaveLength(200);
  // folha A4 cheia: 15, 24 e 35 etiquetas
  expect([3, 4, 5].map(porFolha)).toEqual([15, 24, 35]);
  expect(limitar(0, 1, 200)).toBe(1);
  expect(limitar(Number.NaN, 1, 200)).toBe(1);
});

it("061-C4: texto digitado não vira HTML na folha", () => {
  const html = folhaHtml({
    modelo: { id: "x", titulo: "<img src=x onerror=alert(1)>", subtitulo: "a & b", url: "https://exemplo.com/a.pdf" },
    colunas: 3,
    quantidade: 1,
  });
  expect(html).not.toContain("<img");
  expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
  expect(html).toContain("a &amp; b");
  expect(escapeHtml(`"'`)).toBe("&quot;&#39;");
});

it("061-C5: só aceita link web", () => {
  expect(linkValido("https://jpsys.duckdns.org/manuais/x.pdf")).toBe(true);
  expect(linkValido("javascript:alert(1)")).toBe(false);
  expect(linkValido("manual.pdf")).toBe(false);
});

describe("etiquetas de número de série (spec 076)", () => {
  it("076-C4: um QR por número, com o número e o produto escritos", () => {
    const html = folhaSeriaisHtml({
      itens: [
        { serial: "LUM-LUA-0001", produto: "Luminária <Lua>" },
        { serial: "LUM-LUA-0002", produto: "Luminária <Lua>" },
      ],
      colunas: 4,
    });
    expect(html.match(/<svg /g)).toHaveLength(2);
    expect(html).toContain(qrSvg("LUM-LUA-0001"));
    expect(html).toContain(qrSvg("LUM-LUA-0002"));
    expect(html).toContain("LUM-LUA-0002");
    expect(html).toContain("Luminária &lt;Lua&gt;");
    expect(html).toContain("repeat(4,1fr)");
  });
});
