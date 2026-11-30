/* Spec 049-C1: erros do backend viram mensagem legível, com o nome do campo em português. */
import { afterEach, expect, it, vi } from "vitest";
import { api, ApiError } from "@/shared/api/client";

function respond(status: number, body: unknown) {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));
}
afterEach(() => vi.unstubAllGlobals());

it("campo com o nome em português; erros gerais sem prefixo", async () => {
  respond(400, { errors: { amount: ["Valor acima do limite."], non_field_errors: ["Confira os dados."] } });
  await expect(api("cash", { method: "POST" })).rejects.toThrow("Valor: Valor acima do limite.\nConfira os dados.");
});

it("erro aninhado junta os nomes", async () => {
  respond(400, { errors: { printing: { weight_g: ["Informe o peso."] } } });
  await expect(api("products")).rejects.toThrow("Impressão 3D / Peso: Informe o peso.");
});

it("resposta que não é JSON vira mensagem de servidor", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>", { status: 502 })));
  await expect(api("products")).rejects.toThrow("Resposta inválida do servidor.");
});

it("sucesso devolve o corpo", async () => {
  respond(200, { ok: true });
  await expect(api("x")).resolves.toEqual({ ok: true });
});

/* Spec 046-C2: além da mensagem, o erro carrega os erros por campo, com as chaves da API achatadas. */
it("046-C2 ApiError traz os erros por campo, aninhados com ponto e lista com índice", async () => {
  respond(400, {
    errors: {
      amount: ["Valor acima do limite."],
      items: [{}, { quantity: ["Estoque insuficiente.", "Confira."] }],
      printing: { weight_g: ["Informe o peso."] },
      non_field_errors: ["Confira os dados."],
    },
  });
  const err = (await api("sales", { method: "POST" }).catch((e) => e)) as ApiError;
  expect(err).toBeInstanceOf(ApiError);
  expect(err.status).toBe(400);
  expect(err.fields).toEqual({
    amount: "Valor acima do limite.",
    "items.1.quantity": "Estoque insuficiente. Confira.",
    "printing.weight_g": "Informe o peso.",
    "": "Confira os dados.",
  });
  // a mensagem de texto continua a mesma de antes (quem só mostra o bloco do topo não muda)
  expect(err.message).toContain("Valor: Valor acima do limite.");
});
