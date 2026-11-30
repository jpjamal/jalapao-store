/* Explicação longa recolhida (spec 052): a tela mostra uma frase curta e o resto fica aqui, aberto só por quem quer
   ler. Largura de até 65 caracteres por linha, o confortável para leitura. */
export function HowItWorks({ children, title = "Como funciona" }: { children: React.ReactNode; title?: string }) {
  return (
    <details className="group mt-2 mb-4 text-sm text-muted-foreground max-w-[65ch]">
      <summary className="cursor-pointer select-none font-[family-name:var(--font-display)] text-foreground py-1 w-fit">
        {title}
      </summary>
      <div className="mt-2 space-y-2">{children}</div>
    </details>
  );
}
