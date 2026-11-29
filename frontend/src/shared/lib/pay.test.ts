/* Spec 049-C1: pagamento em lote (spec 028) para na primeira falha e mantém o que já foi pago. */
import { expect, it } from "vitest";
import { payInOrder } from "@/shared/lib/pay";

it("paga na ordem e para na primeira que falhar", async () => {
  const items = [{ id: "a" }, { id: "b" }, { id: "c" }];
  const r = await payInOrder(
    items,
    async (i) => {
      if (i.id === "b") throw new Error("sem saldo");
    },
    (i) => i.id,
  );
  expect(r.paid.map((i) => i.id)).toEqual(["a"]);
  expect(r.rest.map((i) => i.id)).toEqual(["b", "c"]);
  expect(r.error).toBe("1 de 3 já foram pagas. Parou em b: sem saldo");
});

it("tudo pago: sem erro", async () => {
  const r = await payInOrder([{ id: "a" }], async () => undefined, (i) => i.id);
  expect(r).toEqual({ paid: [{ id: "a" }], rest: [], error: "" });
});
