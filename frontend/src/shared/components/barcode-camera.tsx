"use client";
/* Câmera que lê código de barras ou QR (specs 074 e 075), com o leitor do navegador (Chrome no Android). Lê um quadro a
   cada 250 ms e para ao achar uma leitura aceita, ao sair da tela e com o app no fundo. */
import { useEffect, useRef, useSyncExternalStore } from "react";

/* Leitor de código do navegador (Chrome no Android). Não está nos tipos do TypeScript. */
type Detected = { rawValue: string; format: string };
type Detector = { detect: (source: HTMLVideoElement) => Promise<Detected[]> };
type DetectorClass = {
  new (options: { formats: string[] }): Detector;
  getSupportedFormats: () => Promise<string[]>;
};
export const detectorClass = () =>
  (globalThis as unknown as { BarcodeDetector?: DetectorClass }).BarcodeDetector;

/* Câmera traseira lendo um quadro a cada 250 ms; para ao achar um código válido, ao sair da tela e com o app no fundo. */
export function BarcodeCamera({
  formats: wanted,
  accept,
  onCode,
  onStop,
}: {
  /* formatos do leitor, na ordem de preferência; os que o aparelho não lê ficam de fora */
  formats: string[];
  /* leitura que serve vira o código (normalizado); null faz o leitor continuar procurando */
  accept: (raw: string, format: string) => string | null;
  onCode: (code: string) => void;
  onStop: (problem: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
    const onHide = () => {
      if (document.hidden) {
        stop();
        onStop("");
      }
    };
    document.addEventListener("visibilitychange", onHide);
    (async () => {
      const Klass = detectorClass();
      try {
        if (!Klass || !navigator.mediaDevices?.getUserMedia) throw new Error("sem leitor");
        const supported = await Klass.getSupportedFormats();
        const formats = wanted.filter((f) => supported.includes(f));
        if (!formats.length) throw new Error("sem leitor");
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (stopped || !videoRef.current) return stop();
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        const detector = new Klass({ formats });
        const tick = async () => {
          if (stopped || !videoRef.current) return;
          try {
            for (const item of await detector.detect(videoRef.current)) {
              const code = accept(item.rawValue, item.format);
              if (code) {
                navigator.vibrate?.(80);
                stop();
                onCode(code);
                return;
              }
            }
          } catch {
            // quadro que o leitor não conseguiu ler: tenta o próximo
          }
          timer = setTimeout(tick, 250);
        };
        tick();
      } catch (err) {
        if (stopped) return;
        stop();
        const name = err instanceof Error ? err.name : "";
        onStop(
          name === "NotAllowedError"
            ? "O navegador não deixou usar a câmera. Libere a câmera para este site nas permissões do Chrome, ou digite o código."
            : name === "NotFoundError"
              ? "Nenhuma câmera encontrada neste aparelho. Digite o código."
              : err instanceof Error && err.message === "sem leitor"
                ? "Este navegador não lê código de barras. Use o Chrome no Android, ou digite o código."
                : "Não foi possível abrir a câmera. Digite o código.",
        );
      }
    })();
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      stop();
    };
  }, [wanted, accept, onCode, onStop]);
  return (
    <div className="relative overflow-hidden rounded-md border border-separator bg-black aspect-[4/3] max-h-[60vh]">
      <video ref={videoRef} muted playsInline className="h-full w-full object-cover" aria-label="Imagem da câmera" />
      {/* faixa de mira: onde colocar o código */}
      <div aria-hidden className="pointer-events-none absolute inset-x-[10%] top-1/2 h-1/3 -translate-y-1/2 rounded-md border-2 border-primary" />
    </div>
  );
}


const semAssinatura = () => () => {};

/** Se este navegador tem leitor de código (sem quebrar a renderização no servidor). */
export function useCanScan() {
  return useSyncExternalStore(semAssinatura, () => !!detectorClass(), () => false);
}
