"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/shared/api/client";

/* Carrega dados para uma tela (spec 049). Só a resposta da última chamada entra na tela: a anterior é cancelada
   (AbortController) e, se ainda assim chegar depois, é ignorada pelo número da chamada. Assim, digitar rápido na
   busca não mostra o resultado de uma busca velha.

   `key` identifica o que carregar (o caminho da API, com a busca e os filtros); `null` não carrega nada. A chave
   mudou, carrega de novo; `reload()` refaz a chamada atual. Enquanto a chamada nova não volta, `data` continua com
   o último resultado (a lista não pisca) e `loading` fica verdadeiro. */
export function useLoad<T>(key: string | null, load: (signal: AbortSignal) => Promise<T>) {
  const [version, setVersion] = useState(0);
  const current = key === null ? null : `${version}:${key}`;
  const [result, setResult] = useState<{ key: string | null; data: T | null; error: string }>({
    key: null,
    data: null,
    error: "",
  });
  const lastCall = useRef(0);
  // a função muda a cada renderização; o efeito usa a mais recente, mas só roda quando a chave muda
  const loader = useRef(load);
  useEffect(() => {
    loader.current = load;
  });

  useEffect(() => {
    if (current === null) return;
    const call = ++lastCall.current;
    const controller = new AbortController();
    loader.current(controller.signal).then(
      (data) => {
        if (call === lastCall.current) setResult({ key: current, data, error: "" });
      },
      (err: Error) => {
        if (call !== lastCall.current || controller.signal.aborted) return;
        setResult((previous) => ({ key: current, data: previous.data, error: err.message }));
      },
    );
    return () => controller.abort();
  }, [current]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return {
    data: result.data,
    error: result.error,
    loading: current !== null && result.key !== current,
    reload,
  };
}

/* Um caminho da API (`products?search=…`). */
export function useApi<T>(path: string | null) {
  return useLoad<T>(path, (signal) => api<T>(path as string, { signal }));
}
