/* Itens do menu, por grupo. O menu lateral desenha daqui e o cabeçalho das telas tira daqui o grupo (spec 051):
   uma tela nova no menu já ganha o cabeçalho certo. */
import {
  LayoutDashboard, Package, Layers, Images, Boxes, ShoppingBag, PackagePlus, Wallet, Calculator, Plug, SearchCheck, FileUp,
  Megaphone, HandCoins, ScanBarcode, Fingerprint,
} from "lucide-react";

export type NavItem = { href: string; label: string; Icon: typeof Package };

export const groups: { title: string; items: NavItem[] }[] = [
  {
    title: "Loja",
    items: [
      { href: "/", label: "Visão geral", Icon: LayoutDashboard },
      // Categorias saiu do menu (spec 051): fica em Produtos → "Gerenciar categorias"; /categorias continua abrindo
      { href: "/produtos", label: "Produtos", Icon: Package },
      { href: "/insumos", label: "Insumos", Icon: Layers },
      { href: "/estoque", label: "Estoque", Icon: Boxes },
      { href: "/entradas", label: "Compras / produção", Icon: PackagePlus },
      // ler código de barras no celular para lançar compra ou cadastrar produto (spec 074)
      { href: "/escanear", label: "Escanear", Icon: ScanBarcode },
      // histórico de cada unidade e conferência da devolução (spec 075)
      { href: "/numeros-de-serie", label: "Números de série", Icon: Fingerprint },
      { href: "/vendas", label: "Pedidos", Icon: ShoppingBag },
      { href: "/recebimentos", label: "Recebimentos", Icon: HandCoins },
      { href: "/caixa", label: "Caixa", Icon: Wallet },
    ],
  },
  {
    title: "Marketplaces",
    items: [
      { href: "/importacoes", label: "Importações", Icon: FileUp },
      { href: "/ads", label: "Ads e lucro", Icon: Megaphone },
      { href: "/anuncios", label: "Anúncios", Icon: Images },
      { href: "/pesquisa-precos", label: "Pesquisa de mercado", Icon: SearchCheck },
      { href: "/integracoes", label: "Integrações", Icon: Plug },
    ],
  },
  {
    title: "Apoio",
    items: [{ href: "/ferramentas", label: "Ferramentas", Icon: Calculator }],
  },
];

export const navItems = groups.flatMap((g) => g.items);

/* Página atual também nas subpáginas (/ferramentas/etiquetas destaca Ferramentas). */
export function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);
}

/* Grupo do menu da tela atual (Loja, Marketplaces, Apoio); /categorias é de Produtos, que é da Loja. */
export function groupOf(path: string): string | undefined {
  if (path === "/categorias" || path.startsWith("/categorias/")) return "Loja";
  return groups.find((g) => g.items.some((i) => isActive(path, i.href)))?.title;
}
