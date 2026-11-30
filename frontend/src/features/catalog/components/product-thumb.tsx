"use client";
import { useState } from "react";
import { ImageOff } from "lucide-react";
import { BASE } from "@/shared/api/client";

/* Miniatura da primeira foto na lista (spec 052-C7): 40×40 px fixos (a tela não pula), versão pequena gerada pela
   API (`?thumb=1`, até 96 px), mesma rota autenticada da foto. Sem foto, ou se a foto falhar, um ícone neutro. */
export function ProductThumb({ imageId, alt = "" }: { imageId: string | null | undefined; alt?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!imageId || failed === imageId)
    return (
      <span aria-hidden className="inline-flex size-10 shrink-0 items-center justify-center rounded-md border bg-muted text-muted-foreground">
        <ImageOff size={18} />
      </span>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element -- foto privada pelo BFF; o otimizador do Next não tem o cookie
    <img
      src={`${BASE}/api/product-images/${imageId}/content?thumb=1`}
      alt={alt}
      width={40}
      height={40}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(imageId)}
      className="size-10 shrink-0 rounded-md border object-cover bg-muted"
    />
  );
}
