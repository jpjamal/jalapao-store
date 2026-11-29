/* Spec 049-C3: a tela fica com o resultado da última chamada, mesmo quando a anterior responde depois. */
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useApi } from "@/shared/hooks/use-api";

type Pending = { url: string; resolve: (body: unknown) => void; reject: (err: Error) => void };

/* fetch falso que só responde quando o teste manda, e ignora o cancelamento (o pior caso) */
function controlledFetch() {
  const pending: Pending[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(
      (url: string) =>
        new Promise<Response>((resolve, reject) => {
          pending.push({
            url,
            resolve: (body) => resolve(new Response(JSON.stringify(body), { status: 200 })),
            reject,
          });
        }),
    ),
  );
  return pending;
}
afterEach(() => vi.unstubAllGlobals());

it("049-C3: a primeira chamada responde depois da segunda e a tela fica com a segunda", async () => {
  const pending = controlledFetch();
  const { result, rerender } = renderHook(({ path }) => useApi<string[]>(path), {
    initialProps: { path: "products?search=c" },
  });
  rerender({ path: "products?search=caneca" });
  await waitFor(() => expect(pending).toHaveLength(2));

  await act(async () => pending[1].resolve(["Caneca"]));
  await act(async () => pending[0].resolve(["Camiseta", "Caneca", "Capa"]));

  expect(result.current.data).toEqual(["Caneca"]);
  expect(result.current.loading).toBe(false);
});

it("a chamada anterior é cancelada", async () => {
  const pending = controlledFetch();
  const { rerender } = renderHook(({ path }) => useApi(path), { initialProps: { path: "a" } });
  rerender({ path: "b" });
  await waitFor(() => expect(pending).toHaveLength(2));
  const firstCall = vi.mocked(fetch).mock.calls[0][1] as RequestInit;
  expect(firstCall.signal?.aborted).toBe(true);
});

it("loading enquanto carrega, erro legível e reload refaz a chamada", async () => {
  const pending = controlledFetch();
  const { result } = renderHook(() => useApi<{ ok: boolean }>("cash"));
  expect(result.current.loading).toBe(true);
  await waitFor(() => expect(pending).toHaveLength(1));
  await act(async () => pending[0].reject(new Error("rede fora")));
  await waitFor(() => expect(result.current.error).toBe("rede fora"));

  act(() => result.current.reload());
  await waitFor(() => expect(pending).toHaveLength(2));
  await act(async () => pending[1].resolve({ ok: true }));
  expect(result.current.data).toEqual({ ok: true });
  expect(result.current.error).toBe("");
});

it("caminho nulo não chama a API", () => {
  const pending = controlledFetch();
  const { result } = renderHook(() => useApi(null));
  expect(pending).toHaveLength(0);
  expect(result.current.loading).toBe(false);
});
