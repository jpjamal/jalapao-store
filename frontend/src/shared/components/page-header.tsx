"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { groupOf } from "@/shared/layout/navigation";
import { HowItWorks } from "@/shared/components/how-it-works";

/* Cabeçalho padrão das páginas: grupo do menu (eyebrow), título, descrição e ações. O grupo vem do endereço da tela
   (spec 051), igual em todas; subtelas fora do menu podem passar o seu. No celular as ações descem para baixo do
   título e ocupam a largura toda; no computador ficam à direita. */
export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
  back,
  howItWorks,
}: {
  title: string;
  description?: React.ReactNode;
  eyebrow?: string;
  actions?: React.ReactNode;
  back?: { href: string; label: string };
  /* explicação longa, recolhida em "Como funciona" (spec 052); a descrição fica numa frase */
  howItWorks?: React.ReactNode;
}) {
  const path = usePathname();
  eyebrow = eyebrow ?? groupOf(path);
  return (
    <header className="mb-6 md:mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {back && (
          <Link href={back.href} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-3 py-1">
            <ChevronLeft size={16} aria-hidden /> {back.label}
          </Link>
        )}
        {eyebrow && (
          <p className="text-xs tracking-[.2em] uppercase text-muted-foreground mb-2">
            {eyebrow}
          </p>
        )}
        <h1 className="mb-2">{title}</h1>
        {description && (
          <p className="text-muted-foreground max-w-[65ch]">{description}</p>
        )}
        {howItWorks && <HowItWorks>{howItWorks}</HowItWorks>}
      </div>
      {actions && (
        <div className="flex flex-col gap-2 sm:flex-row sm:shrink-0 [&>*]:w-full sm:[&>*]:w-auto">
          {actions}
        </div>
      )}
    </header>
  );
}
