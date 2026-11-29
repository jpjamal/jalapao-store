import { Card } from "@/shared/ui/card";

/* Número do período com a comparação ao anterior (spec 045). A variação vem escrita, com seta; a cor não carrega
   informação. O número quebra e diminui em tela estreita, para valor grande não estourar o cartão (`.money` não
   quebra linha por padrão; aqui pode). */
export function KpiCard({
  title,
  value,
  variation,
  support,
}: {
  title: string;
  value: string;
  variation: string;
  support?: string;
}) {
  return (
    <Card className="p-3 sm:p-5 min-w-0">
      <p className="text-sm text-muted-foreground mb-1">{title}</p>
      <p style={{ whiteSpace: "normal", overflowWrap: "anywhere" }} className="money text-lg sm:text-2xl xl:text-3xl mb-1">{value}</p>
      <p className="text-xs sm:text-sm">{variation}</p>
      {support && <p className="text-xs sm:text-sm text-muted-foreground mt-1">{support}</p>}
    </Card>
  );
}
