import Link from "next/link";
import { Card } from "@/shared/ui/card";
import { PageHeader } from "@/shared/components/page-header";
export default function Tools() {
  return (
    <>
      <PageHeader
        title="Ferramentas da loja"
        description="As ferramentas que você já usa, com as mesmas regras de cálculo — agora dentro do sistema, sem sair da sessão."
      />
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
        {[
          [
            "impressao-3d",
            "Impressão 3D",
            "Filamento, energia, tempo e margem — e salva a peça no catálogo.",
          ],
          [
            "calculadora",
            "Taxas de marketplace",
            "Quanto sobra no bolso depois do que a plataforma retém.",
          ],
          [
            "roas",
            "Calculadora de ROAS",
            "Quanto o anúncio precisa vender por R$ 1 gasto em Ads para empatar ou dar lucro.",
          ],
          [
            "orcamento",
            "Orçamento",
            "Escolha produtos 3D e gere o orçamento para o cliente, só com o valor final.",
          ],
          [
            "etiquetas",
            "Etiquetas",
            "ZPL da Shopee vira PDF nomeado pelo destinatário.",
          ],
          [
            "etiquetas-qr",
            "Etiquetas de QR code",
            "QR code do manual (Dummy Aranha e outros) em folha A4 para imprimir e recortar.",
          ],
        ].map(([slug, title, description]) => (
          <Link
            key={slug}
            href={`/ferramentas/${slug}`}
            className="group rounded-xl focus-visible:outline-2 focus-visible:outline-ring"
          >
            <Card className="h-full transition-colors group-hover:border-primary">
              <h2>{title}</h2>
              <p className="text-muted-foreground mb-6">{description}</p>
              <span className="text-primary font-semibold">Abrir ferramenta →</span>
            </Card>
          </Link>
        ))}
      </div>
      <p className="text-sm text-muted-foreground mt-6">
        Taxas da calculadora são estimativas preservadas do sistema anterior.
        Nas vendas, registre as taxas efetivamente cobradas.
      </p>
    </>
  );
}
