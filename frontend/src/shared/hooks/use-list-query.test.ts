/* Spec 058-C4: chave só de tela (fora da query), chaves que não contam como filtro e troca de várias de uma vez. */
import { act, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { useListQuery } from "@/shared/hooks/use-list-query";

const inicial = { channel: "", periodo: "", date_from: "", date_to: "" };
const opcoes = { uiOnly: ["periodo"], uncounted: ["date_from", "date_to"] };

it("um período vai para a query só como datas e conta como um filtro", () => {
  const { result } = renderHook(() => useListQuery(inicial, opcoes));
  act(() => result.current.setFilters({ periodo: "mes", date_from: "2026-12-01", date_to: "2026-12-10" }));
  const params = new URLSearchParams(result.current.queryString);
  expect(params.get("date_from")).toBe("2026-12-01");
  expect(params.get("date_to")).toBe("2026-12-10");
  expect(params.has("periodo")).toBe(false);
  expect(result.current.activeFilterCount).toBe(1);
  expect(result.current.hasActiveFilters).toBe(true);
});

it("trocar o período volta à página 1 e limpar volta para Todas", () => {
  const { result } = renderHook(() => useListQuery(inicial, opcoes));
  act(() => result.current.setPage(3));
  act(() => result.current.setFilters({ periodo: "mes_passado", date_from: "2026-11-01", date_to: "2026-11-30" }));
  expect(result.current.page).toBe(1);
  act(() => result.current.clear());
  expect(result.current.filters).toEqual(inicial);
  expect(result.current.activeFilterCount).toBe(0);
});

it("sem as opções, todas as chaves vão para a query e contam", () => {
  const { result } = renderHook(() => useListQuery({ a: "", b: "" }));
  act(() => result.current.setFilters({ a: "1", b: "2" }));
  expect(result.current.queryString).toContain("a=1");
  expect(result.current.activeFilterCount).toBe(2);
});
