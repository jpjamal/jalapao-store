/* Spec 049-C1: partes das etiquetas que não dependem do navegador (pedido no ZPL e nome do arquivo). */
import { expect, it } from "vitest";
import {
  camposVazios, extrairPedidoZpl, nomeArquivo, nomeUnico, sigla, slug, type Etiqueta,
} from "@/features/tools/lib/etiquetas";

it("extrai o número do pedido dos campos de texto do ZPL", () => {
  expect(extrairPedidoZpl("^XA^FO10,10^FDPedido 2511290ABC12DE^FS^XZ")).toBe("2511290ABC12DE");
  expect(extrairPedidoZpl("^XA^GFA,1,1,1,FF^XZ")).toBe("");
});

it("nome de arquivo sem acento e com a sigla do estado", () => {
  expect(slug("  João da Silva / Palmas ")).toBe("joao_da_silva_palmas");
  expect(sigla("Tocantins")).toBe("TO");
  expect(sigla("to")).toBe("TO");
  const et = {
    id: 1, arquivo: "lote.txt", indice: 0,
    campos: { ...camposVazios(), pedido: "2511290ABC12DE", nome: "Maria Souza Lima", cidade: "Palmas", uf: "Tocantins" },
  };
  expect(nomeArquivo(et, "nome_cidade_uf")).toBe("2511290abc12de_maria_souza_lima_palmas_to");
  expect(nomeArquivo(et, "curto_cidade")).toBe("2511290abc12de_maria_lima_palmas");
});

it("nome repetido ganha sufixo", () => {
  const outras = [{ id: 1, nome: "maria" }, { id: 2, nome: "maria_2" }] as Etiqueta[];
  expect(nomeUnico("maria", 3, outras)).toBe("maria_3");
  expect(nomeUnico("maria", 1, outras)).toBe("maria");
});
