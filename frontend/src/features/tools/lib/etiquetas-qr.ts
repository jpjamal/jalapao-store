/* Etiquetas de QR code (spec 061): folha A4 com o QR do manual, pronta para imprimir e recortar.
   Tudo aqui é puro (sem navegador) para dar teste; a tela só abre a aba e chama a impressão. */
import QRCode from "qrcode";

export type ModeloQr = { id: string; titulo: string; subtitulo: string; url: string };

// Os manuais ficam no SILO, servidos em /manuais/<arquivo> (spec 020). O bucket não deixa listar, então a lista
// é esta: manual novo entra aqui com o nome do arquivo que subiu pelo painel do SILO.
export const MANUAIS: ModeloQr[] = [
  {
    id: "dummy-13",
    titulo: "Dummy Aranha",
    subtitulo: "Manual de montagem",
    url: "https://jpsys.duckdns.org/manuais/dummy-13.pdf",
  },
];

export const COLUNAS = [3, 4, 5] as const;
export const MAX_ETIQUETAS = 200;

// A4 com margem de 8 mm deixa 194 × 281 mm. Cada número de colunas tem linhas fixas por folha, e a etiqueta tem
// altura fixa para a folha encaixar sempre igual; o QR (mm) é o maior que cabe com o texto embaixo.
const LINHAS: Record<number, number> = { 3: 5, 4: 6, 5: 7 };
const LADO_QR: Record<number, number> = { 3: 36, 4: 28, 5: 23 };
const AREA_ALTURA_MM = 281;

export function porFolha(colunas: number): number {
  return colunas * (LINHAS[colunas] ?? LINHAS[3]);
}

export function linkValido(url: string): boolean {
  try {
    const u = new URL(url.trim());
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

export function escapeHtml(texto: string): string {
  return texto.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export function limitar(valor: number, min: number, max: number): number {
  if (!Number.isFinite(valor)) return min;
  return Math.min(max, Math.max(min, Math.trunc(valor)));
}

/* QR em SVG: um quadrado por módulo escuro, numa trilha só, com a margem branca de 4 módulos que a norma pede.
   Correção de erro M: aguenta um risco ou dobra na etiqueta sem deixar o código grande demais. */
export function qrSvg(texto: string): string {
  const { modules } = QRCode.create(texto, { errorCorrectionLevel: "M" });
  const n = modules.size;
  const margem = 4;
  let d = "";
  for (let lin = 0; lin < n; lin++) {
    for (let col = 0; col < n; col++) {
      if (modules.get(lin, col)) d += `M${col + margem} ${lin + margem}h1v1h-1z`;
    }
  }
  const lado = n + margem * 2;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${lado} ${lado}" shape-rendering="crispEdges" role="img" aria-label="QR code">` +
    `<rect width="${lado}" height="${lado}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`
  );
}

export type Folha = { modelo: ModeloQr; colunas: number; quantidade: number };

/* Documento completo da aba de impressão. O SVG do QR é o mesmo em todas as etiquetas: gera uma vez. */
export function folhaHtml({ modelo, colunas, quantidade }: Folha): string {
  const cols = (COLUNAS as readonly number[]).includes(colunas) ? colunas : 3;
  const qtd = limitar(quantidade, 1, MAX_ETIQUETAS);
  const lado = LADO_QR[cols];
  const altura = Math.floor((AREA_ALTURA_MM / LINHAS[cols]) * 10) / 10 - 0.3;
  const titulo = escapeHtml(modelo.titulo);
  const subtitulo = escapeHtml(modelo.subtitulo);
  const svg = qrSvg(modelo.url.trim());
  const etiqueta =
    `<div class="et">${svg}<strong>${titulo}</strong>` +
    (subtitulo ? `<span>${subtitulo}</span>` : "") +
    `<small>Aponte a câmera do celular</small></div>`;
  const fonte = cols === 3 ? 11 : cols === 4 ? 9.5 : 8.5;
  return (
    `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">` +
    `<title>Etiquetas QR - ${titulo}</title><style>` +
    `@page{size:A4 portrait;margin:8mm}` +
    `*{box-sizing:border-box}html,body{margin:0;background:#fff;color:#000;font-family:Arial,Helvetica,sans-serif}` +
    `.grade{display:grid;grid-template-columns:repeat(${cols},1fr);gap:0}` +
    `.et{break-inside:avoid;page-break-inside:avoid;display:flex;flex-direction:column;align-items:center;` +
    `justify-content:center;height:${altura}mm;overflow:hidden;text-align:center;padding:2mm;border:0.3mm dashed #aaa;font-size:${fonte}pt;line-height:1.2}` +
    `.et svg{width:${lado}mm;height:${lado}mm;margin-bottom:1.5mm}` +
    `.et strong{font-size:1.15em}.et small{font-size:.8em;color:#444;margin-top:.5mm}` +
    `</style></head><body><div class="grade">${etiqueta.repeat(qtd)}</div></body></html>`
  );
}

export type EtiquetaSerie = { serial: string; produto: string };

/* Etiquetas de número de série (spec 076): um QR por unidade, com o número e o nome do produto embaixo, na mesma
   grade A4 das etiquetas de manual. O QR leva só o número: lido na venda, ele já diz qual é o produto. */
export function folhaSeriaisHtml({ itens, colunas }: { itens: EtiquetaSerie[]; colunas: number }): string {
  const cols = (COLUNAS as readonly number[]).includes(colunas) ? colunas : 3;
  const lado = LADO_QR[cols] - 4;
  const altura = Math.floor((AREA_ALTURA_MM / LINHAS[cols]) * 10) / 10 - 0.3;
  const fonte = cols === 3 ? 10 : cols === 4 ? 9 : 8;
  const etiquetas = itens
    .map(({ serial, produto }) =>
      `<div class="et">${qrSvg(serial)}<strong>${escapeHtml(serial)}</strong><span>${escapeHtml(produto)}</span></div>`)
    .join("");
  return (
    `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">` +
    `<title>Etiquetas de número de série</title><style>` +
    `@page{size:A4 portrait;margin:8mm}` +
    `*{box-sizing:border-box}html,body{margin:0;background:#fff;color:#000;font-family:Arial,Helvetica,sans-serif}` +
    `.grade{display:grid;grid-template-columns:repeat(${cols},1fr);gap:0}` +
    `.et{break-inside:avoid;page-break-inside:avoid;display:flex;flex-direction:column;align-items:center;` +
    `justify-content:center;height:${altura}mm;overflow:hidden;text-align:center;padding:2mm;border:0.3mm dashed #aaa;font-size:${fonte}pt;line-height:1.2}` +
    `.et svg{width:${lado}mm;height:${lado}mm;margin-bottom:1.5mm}` +
    `.et strong{font-family:Consolas,monospace;font-size:1.05em;word-break:break-all}.et span{font-size:.85em;color:#333}` +
    `</style></head><body><div class="grade">${etiquetas}</div></body></html>`
  );
}

/* Abre a folha numa aba própria e pede para imprimir; precisa ser chamado direto do toque no botão (pop-up). */
export function imprimirFolha(html: string): string | null {
  const win = window.open("", "_blank");
  if (!win) return "O navegador bloqueou a nova aba. Permita pop-ups para imprimir as etiquetas.";
  win.document.write(html);
  win.document.close();
  window.setTimeout(() => {
    win.focus();
    win.print();
  }, 300);
  return null;
}
