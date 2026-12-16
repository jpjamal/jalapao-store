/* Spec 052-C4 e 052-C5: selo com texto e ícone (nunca só cor) e estado vazio que diz o que fazer. */
import { createElement as h } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Empty, ListSkeleton } from "@/shared/components/feedback";
import { STATUS, StatusBadge, type StatusKey } from "@/shared/lib/status";

afterEach(cleanup);

it("052-C4 todo selo de situação tem texto e ícone", () => {
  for (const key of Object.keys(STATUS) as StatusKey[]) {
    const { container, unmount } = render(h(StatusBadge, { status: key }));
    expect(container.textContent).toBe(STATUS[key].label);
    expect(container.querySelector("svg[aria-hidden]")).not.toBeNull();
    unmount();
  }
});

it("052-C5 lista vazia mostra a frase e a ação principal", () => {
  const onNew = vi.fn();
  render(h(Empty, { action: h("button", { onClick: onNew }, "Cadastrar insumo") }, "Nenhum insumo ainda."));
  expect(screen.getByText("Nenhum insumo ainda.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Cadastrar insumo" }));
  expect(onNew).toHaveBeenCalledOnce();
});

it("052-C5 com filtro ativo, oferece limpar os filtros", () => {
  const onClear = vi.fn();
  render(h(Empty, { onClear }, "não aparece"));
  expect(screen.getByText("Nada com esses filtros.")).toBeTruthy();
  expect(screen.queryByText("não aparece")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }));
  expect(onClear).toHaveBeenCalledOnce();
});

it("052-C6 esqueleto anuncia o carregamento para leitor de tela", () => {
  render(h(ListSkeleton, { rows: 3, label: "Carregando pedidos…" }));
  expect(screen.getByRole("status", { name: "Carregando pedidos…" })).toBeTruthy();
});
