/* Spec 049-C1: busca sem acento e ordem de número como número (spec 027). */
import { expect, it } from "vitest";
import { compareCells, directionLabel, fold, matchesSearch, nextSort, orderingParam, sortRows } from "@/shared/lib/list";

it("busca ignora acento e maiúscula, e exige todas as palavras", () => {
  expect(fold("Ação Câmera")).toBe("acao camera");
  expect(matchesSearch("cafe PRETO", "Café", "Preto 250 g")).toBe(true);
  expect(matchesSearch("cafe azul", "Café", "Preto")).toBe(false);
  expect(matchesSearch("   ", "qualquer")).toBe(true);
});

it("número em texto ordena como número; vazio vai para o fim", () => {
  expect(compareCells("10", "9")).toBeGreaterThan(0);
  const rows = [{ v: "10" }, { v: "" }, { v: "9" }, { v: "100" }];
  const get = { v: (r: { v: string }) => r.v };
  expect(sortRows(rows, { key: "v", dir: "asc" }, get).map((r) => r.v)).toEqual(["9", "10", "100", ""]);
  expect(sortRows(rows, { key: "v", dir: "desc" }, get).map((r) => r.v)).toEqual(["100", "10", "9", ""]);
});

it("clique: crescente, decrescente, padrão; parâmetro do backend", () => {
  const a = nextSort(null, "name");
  const b = nextSort(a, "name");
  expect([a, b, nextSort(b, "name")]).toEqual([{ key: "name", dir: "asc" }, { key: "name", dir: "desc" }, null]);
  expect(orderingParam(b)).toBe("-name");
  expect(orderingParam(null)).toBe("");
  expect(directionLabel("date", "asc")).toBe("mais antigo primeiro");
});
