"use client";
import { useEffect, useRef } from "react";
import { Button } from "@/shared/ui/button";

/* Erro sem campo (spec 046): bloco no topo, e a tela rola até ele quando aparece — no celular, com o formulário
   rolado, o dono vê que algo deu errado. */
export function ErrorMessage({ message }: { message: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (message) ref.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }, [message]);
  return message ? (
    <div
      ref={ref}
      role="alert"
      className="border border-destructive text-destructive rounded-md p-3 mb-4 whitespace-pre-wrap"
    >
      {message}
    </div>
  ) : null;
}

/* Estado vazio (spec 052): diz o que fazer. Sem nada cadastrado, a frase vem com a ação principal (`action`); com
   filtro ativo (`onClear`), "Nada com esses filtros" e o botão que limpa. */
export function Empty({
  children,
  action,
  onClear,
}: {
  children?: React.ReactNode;
  action?: React.ReactNode;
  onClear?: () => void;
}) {
  if (onClear)
    return (
      <div className="py-8 flex flex-col items-center gap-3 text-center">
        <p className="text-muted-foreground">Nada com esses filtros.</p>
        <Button variant="outline" size="sm" onClick={onClear}>Limpar filtros</Button>
      </div>
    );
  return (
    <div className="py-8 flex flex-col items-center gap-3 text-center">
      <p className="text-muted-foreground">{children}</p>
      {action}
    </div>
  );
}

/* Esqueleto enquanto carrega (spec 052): blocos no lugar do conteúdo, com a altura parecida com a da lista, para a
   tela não pular quando os dados chegam. Sem brilho para quem pediu menos movimento. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`rounded-md bg-muted motion-safe:animate-pulse ${className}`} />;
}

export function ListSkeleton({ rows = 5, label = "Carregando…" }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} className="space-y-3 py-2">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-12 w-full" />
      ))}
    </div>
  );
}
