/* Preço sugerido na venda (spec 059): última venda do produto no canal escolhido; sem ela, a última em qualquer
   canal; nunca vendido, o preço do cadastro; sem nada disso, vazio para a pessoa digitar. `origem` diz de onde veio,
   embaixo do campo. */
import { diaBr } from "@/features/sales/supply-kit";

export type LastPrice = { unit_price: string; sold_on: string; channel: string };
export type LastPrices = { product_id: string; last: LastPrice; by_channel: Record<string, LastPrice> }[];

/* "na Shopee", "no Mercado Livre"…: o nome do canal com a preposição certa */
const NO_CANAL: Record<string, string> = {
  direct: "em Boca a boca", site: "no Site Jalapão", mercado_livre: "no Mercado Livre", shopee: "na Shopee",
  other: "em outro canal",
};
const noCanal = (channel: string) => NO_CANAL[channel] || `em ${channel}`;

export function sugerirPreco(
  productId: string,
  channel: string,
  lastPrices: LastPrices | null,
  cadastro: string | undefined,
): { price: string; origem: string } {
  if (!productId) return { price: "", origem: "" };
  const row = lastPrices?.find((r) => r.product_id === productId);
  const mesmo = row?.by_channel[channel];
  if (mesmo) return { price: mesmo.unit_price, origem: `Última venda ${noCanal(channel)} em ${diaBr(mesmo.sold_on)}` };
  if (row) {
    const l = row.last;
    return {
      price: l.unit_price,
      origem: `Sem venda ${noCanal(channel)}; última venda ${noCanal(l.channel)} em ${diaBr(l.sold_on)}`,
    };
  }
  if (cadastro && Number(cadastro) > 0) return { price: cadastro, origem: "Preço do cadastro (produto ainda não vendido)" };
  return { price: "", origem: "Produto sem preço anterior: digite o preço" };
}
