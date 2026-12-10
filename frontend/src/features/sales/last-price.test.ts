/* Spec 059-C1: de onde vem o preço sugerido na venda, e o texto que diz isso. */
import { expect, it } from "vitest";
import { sugerirPreco, type LastPrices } from "@/features/sales/last-price";

const ultimos: LastPrices = [
  {
    product_id: "fone",
    last: { unit_price: "100.31", sold_on: "2026-12-09", channel: "shopee" },
    by_channel: {
      shopee: { unit_price: "100.31", sold_on: "2026-12-09", channel: "shopee" },
      direct: { unit_price: "90.00", sold_on: "2026-12-02", channel: "direct" },
    },
  },
];

it("última venda no mesmo canal", () => {
  expect(sugerirPreco("fone", "shopee", ultimos, "0")).toEqual({
    price: "100.31", origem: "Última venda na Shopee em 09/12/2026",
  });
  expect(sugerirPreco("fone", "direct", ultimos, "0")).toEqual({
    price: "90.00", origem: "Última venda em Boca a boca em 02/12/2026",
  });
});

it("canal sem venda usa a última de qualquer canal e diz qual", () => {
  expect(sugerirPreco("fone", "site", ultimos, "0")).toEqual({
    price: "100.31", origem: "Sem venda no Site Jalapão; última venda na Shopee em 09/12/2026",
  });
});

it("nunca vendido: preço do cadastro, ou vazio para digitar", () => {
  expect(sugerirPreco("caneca", "shopee", ultimos, "35.00")).toEqual({
    price: "35.00", origem: "Preço do cadastro (produto ainda não vendido)",
  });
  expect(sugerirPreco("caneca", "shopee", ultimos, "0.00")).toEqual({
    price: "", origem: "Produto sem preço anterior: digite o preço",
  });
  expect(sugerirPreco("caneca", "shopee", null, undefined)).toEqual({
    price: "", origem: "Produto sem preço anterior: digite o preço",
  });
});

it("sem produto escolhido não sugere nada", () => {
  expect(sugerirPreco("", "shopee", ultimos, "10.00")).toEqual({ price: "", origem: "" });
});
