"use client";
import { useMemo, useState } from "react";
import { Printer } from "lucide-react";
import { Input } from "@/shared/ui/input";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { PageHeader } from "@/shared/components/page-header";
import { ErrorMessage } from "@/shared/components/feedback";
import {
  COLUNAS, MANUAIS, MAX_ETIQUETAS, folhaHtml, limitar, linkValido, porFolha, qrSvg, type ModeloQr,
} from "@/features/tools/lib/etiquetas-qr";

/* Etiquetas de QR code (spec 061): escolhe o manual, quantas etiquetas e quantas por linha, e a folha abre numa aba
   própria já pedindo para imprimir. Nada é gravado. */

const OUTRO = "outro";

export default function EtiquetasQr() {
  const [escolha, setEscolha] = useState<string>(MANUAIS[0].id);
  const [titulo, setTitulo] = useState("");
  const [subtitulo, setSubtitulo] = useState("Manual de montagem");
  const [url, setUrl] = useState("");
  const [colunas, setColunas] = useState(3);
  const [quantidade, setQuantidade] = useState("15");
  const [error, setError] = useState("");

  const modelo: ModeloQr | null =
    escolha === OUTRO
      ? titulo.trim() && linkValido(url)
        ? { id: OUTRO, titulo: titulo.trim(), subtitulo: subtitulo.trim(), url: url.trim() }
        : null
      : (MANUAIS.find((m) => m.id === escolha) ?? null);
  const qtd = limitar(Number(quantidade), 1, MAX_ETIQUETAS);
  const previa = useMemo(() => (modelo ? qrSvg(modelo.url) : ""), [modelo?.url]); // eslint-disable-line react-hooks/exhaustive-deps

  function imprimir(alvo: ModeloQr | null = modelo) {
    if (!alvo) {
      setError("Informe o nome e um link que comece com https://.");
      return;
    }
    const win = window.open("", "_blank");
    if (!win) {
      setError("O navegador bloqueou a nova aba. Permita pop-ups para imprimir as etiquetas.");
      return;
    }
    setError("");
    win.document.write(folhaHtml({ modelo: alvo, colunas, quantidade: qtd }));
    win.document.close();
    window.setTimeout(() => {
      win.focus();
      win.print();
    }, 300);
  }

  return (
    <>
      <PageHeader
        title="Etiquetas de QR code"
        description="QR code do manual em folha A4, pronto para imprimir e recortar. Escolha o manual e clique em imprimir."
        back={{ href: "/ferramentas", label: "Ferramentas" }}
      />
      <ErrorMessage message={error} />

      <div className="grid lg:grid-cols-[1fr_auto] gap-5">
        <Card>
          <h2>Manual</h2>
          <div className="grid gap-3 mb-5" role="radiogroup" aria-label="Manual">
            {MANUAIS.map((m) => (
              <div key={m.id} className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-lg border p-3">
                <label className="flex items-center gap-3 flex-1 cursor-pointer">
                  <input type="radio" name="manual" checked={escolha === m.id} onChange={() => setEscolha(m.id)} />
                  <span>
                    <strong className="block">{m.titulo}</strong>
                    <span className="text-sm text-muted-foreground break-all">{m.url}</span>
                  </span>
                </label>
                <Button type="button" onClick={() => { setEscolha(m.id); imprimir(m); }}>
                  <Printer size={18} aria-hidden className="mr-2" /> Imprimir {qtd} etiquetas
                </Button>
              </div>
            ))}
            <label className="flex items-center gap-3 rounded-lg border p-3 cursor-pointer">
              <input type="radio" name="manual" checked={escolha === OUTRO} onChange={() => setEscolha(OUTRO)} />
              <strong>Outro link</strong>
            </label>
          </div>

          {escolha === OUTRO && (
            <div className="grid sm:grid-cols-2 gap-4 mb-5">
              <div>
                <label htmlFor="qr-titulo">Nome na etiqueta</label>
                <Input id="qr-titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={40} />
              </div>
              <div>
                <label htmlFor="qr-subtitulo">Linha de baixo</label>
                <Input id="qr-subtitulo" value={subtitulo} onChange={(e) => setSubtitulo(e.target.value)} maxLength={40} />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="qr-url">Link do QR code</label>
                <Input id="qr-url" type="url" inputMode="url" value={url} placeholder="https://"
                  onChange={(e) => setUrl(e.target.value)} />
              </div>
            </div>
          )}

          <h2>Folha</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="qr-colunas">Etiquetas por linha</label>
              <select id="qr-colunas" value={colunas} onChange={(e) => setColunas(Number(e.target.value))}>
                {COLUNAS.map((c) => (
                  <option key={c} value={c}>{c} por linha</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="qr-quantidade">Quantidade de etiquetas</label>
              <Input id="qr-quantidade" inputMode="numeric" value={quantidade}
                onChange={(e) => setQuantidade(e.target.value.replace(/\D/g, ""))} />
              <p className="text-sm text-muted-foreground mt-1">
                Uma folha A4 cabe {porFolha(colunas)} com {colunas} por linha. Máximo {MAX_ETIQUETAS}.
              </p>
            </div>
          </div>
          <div className="mt-5">
            <Button type="button" disabled={!modelo} onClick={() => imprimir()}>
              <Printer size={18} aria-hidden className="mr-2" /> Imprimir {qtd} etiquetas
            </Button>
          </div>
        </Card>

        <Card className="lg:w-64">
          <h2>Prévia</h2>
          {modelo ? (
            <div className="flex flex-col items-center text-center bg-white text-black rounded-md p-3">
              <div className="w-40 h-40" dangerouslySetInnerHTML={{ __html: previa }} />
              <strong className="mt-2">{modelo.titulo}</strong>
              {modelo.subtitulo && <span className="text-sm">{modelo.subtitulo}</span>}
              <small className="text-xs text-neutral-600">Aponte a câmera do celular</small>
            </div>
          ) : (
            <p className="text-muted-foreground">Preencha o nome e o link para ver o QR code.</p>
          )}
          <p className="text-sm text-muted-foreground mt-3">Teste com a câmera do celular antes de imprimir.</p>
        </Card>
      </div>
    </>
  );
}
