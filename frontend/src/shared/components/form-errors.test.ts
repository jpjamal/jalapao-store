/* Spec 046-C2: erro no próprio campo, com aria-invalid, descrição ligada e foco no primeiro erro. */
import { createElement as h, useEffect, useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { ApiError } from "@/shared/api/client";
import { FormErrorsProvider, useFormErrors } from "@/shared/components/form-errors";
import { Input } from "@/shared/ui/input";

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn(); // jsdom não rola
});
afterEach(cleanup);

let reportRef: ((e: unknown) => string) | null = null;

function Form({ onSubmit }: { onSubmit: () => void }) {
  const form = useFormErrors();
  const [general, setGeneral] = useState("");
  const { report } = form;
  useEffect(() => {
    reportRef = (e) => {
      const msg = report(e);
      setGeneral(msg);
      return msg;
    };
  }, [report]);
  return h(
    FormErrorsProvider,
    { errors: form.errors },
    h("p", { "data-testid": "topo" }, general),
    h(
      "form",
      { ...form.formProps, onSubmit: (e: React.FormEvent) => { e.preventDefault(); onSubmit(); } },
      h("label", { htmlFor: "nome" }, "Nome"),
      h(Input, { id: "nome", name: "name", required: true }),
      h("label", { htmlFor: "valor" }, "Valor"),
      h(Input, { id: "valor", name: "amount", type: "number", min: "0", max: "1000000", defaultValue: "5" }),
      h("button", { type: "submit" }, "Salvar"),
    ),
  );
}

it("046-C2 o navegador não valida; a checagem local marca o campo, foca e não envia", async () => {
  const onSubmit = vi.fn();
  render(h(Form, { onSubmit }));
  const form = screen.getByRole("button", { name: "Salvar" }).closest("form")!;
  expect(form.noValidate).toBe(true);
  fireEvent.submit(form);
  expect(onSubmit).not.toHaveBeenCalled();
  const nome = screen.getByLabelText("Nome");
  await waitFor(() => expect(nome.getAttribute("aria-invalid")).toBe("true"));
  const descricao = document.getElementById(nome.getAttribute("aria-describedby")!);
  expect(descricao?.textContent).toBe("Preencha este campo.");
  await waitFor(() => expect(document.activeElement).toBe(nome));
});

it("046-C2 valor acima do teto mostra a mesma mensagem da API ao sair do campo", async () => {
  render(h(Form, { onSubmit: vi.fn() }));
  const valor = screen.getByLabelText("Valor") as HTMLInputElement;
  fireEvent.change(valor, { target: { value: "2000000" } });
  fireEvent.blur(valor);
  await waitFor(() => expect(valor.getAttribute("aria-invalid")).toBe("true"));
  expect(screen.getByText(/Valor acima do limite de R\$ 1\.000\.000,00/)).toBeTruthy();
  fireEvent.change(valor, { target: { value: "10" } });
  fireEvent.blur(valor);
  await waitFor(() => expect(valor.getAttribute("aria-invalid")).toBeNull());
});

it("046-C2 erro da API vai para o campo; o que não tem campo na tela volta para o bloco do topo", async () => {
  render(h(Form, { onSubmit: vi.fn() }));
  const err = new ApiError("texto", { amount: "Valor acima do limite.", sold_on: "Data futura.", "": "Confira." }, 400);
  act(() => {
    reportRef!(err);
  });
  const valor = screen.getByLabelText("Valor");
  await waitFor(() => expect(valor.getAttribute("aria-invalid")).toBe("true"));
  expect(document.getElementById(valor.getAttribute("aria-describedby")!)?.textContent).toBe("Valor acima do limite.");
  await waitFor(() => expect(document.activeElement).toBe(valor));
  expect(screen.getByTestId("topo").textContent).toBe("Data do pedido: Data futura.\nConfira.");
});

it("057-C2 erro corrigido some enquanto digita; digitando, nenhum erro novo aparece antes de sair do campo", async () => {
  render(h(Form, { onSubmit: vi.fn() }));
  const form = screen.getByRole("button", { name: "Salvar" }).closest("form")!;
  fireEvent.submit(form);
  const nome = screen.getByLabelText("Nome");
  await waitFor(() => expect(nome.getAttribute("aria-invalid")).toBe("true"));
  fireEvent.input(nome, { target: { value: "Fone" } });
  await waitFor(() => expect(nome.getAttribute("aria-invalid")).toBeNull());
  expect(screen.queryByText("Preencha este campo.")).toBeNull();
  // valor que fica inválido durante a digitação só é marcado ao sair do campo
  const valor = screen.getByLabelText("Valor");
  fireEvent.input(valor, { target: { value: "2000000" } });
  expect(valor.getAttribute("aria-invalid")).toBeNull();
});
