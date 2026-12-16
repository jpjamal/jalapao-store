import Link from "next/link";
import { brl } from "@/shared/lib/format";
import { Card } from "@/shared/ui/card";
import { type Dashboard } from "@/features/dashboard/types";

/* "Precisa de atenção" (spec 045): o que pede ação agora, com o link para a tela certa. Não depende do período. */
export function AttentionList({ attention }: { attention: Dashboard["attention"] }) {
  const { out_of_stock: semEstoque, overdue: atrasadas, supplies_zero: insumos } = attention;
  const nomes = (items: { name: string }[], total: number) =>
    items.map((i) => i.name).join(", ") + (total > items.length ? ` e mais ${total - items.length}` : "");
  const itens = [
    semEstoque.count > 0 && (
      <li key="estoque">
        <Link href="/estoque" className="underline font-semibold">
          {semEstoque.count} {semEstoque.count === 1 ? "produto ativo sem estoque" : "produtos ativos sem estoque"}
        </Link>
        : {nomes(semEstoque.items, semEstoque.count)}.
      </li>
    ),
    atrasadas.count > 0 && (
      <li key="receber">
        <Link href="/recebimentos" className="underline font-semibold">
          {atrasadas.count} {atrasadas.count === 1 ? "pedido a receber" : "pedidos a receber"} há mais de {atrasadas.days} dias
        </Link>
        , somando <span className="money">{brl(atrasadas.total)}</span>.
      </li>
    ),
    insumos.count > 0 && (
      <li key="insumos">
        <Link href="/insumos" className="underline font-semibold">
          {insumos.count} {insumos.count === 1 ? "insumo em uso está zerado" : "insumos em uso estão zerados"}
        </Link>
        : {nomes(insumos.items, insumos.count)}.
      </li>
    ),
  ].filter(Boolean);
  return (
    <Card className="min-w-0">
      <h3 className="text-lg mb-2">Precisa de atenção</h3>
      {itens.length ? (
        <ul className="list-disc pl-5 space-y-2 text-sm">{itens}</ul>
      ) : (
        <p className="text-muted-foreground">Nada pendente.</p>
      )}
    </Card>
  );
}
