"use client";
/* Erro no próprio campo (spec 046). Um jeito só para todos os formulários:
   - o navegador não valida sozinho (`noValidate`); a checagem local (obrigatório, mínimo, máximo) roda ao sair do
     campo e ao enviar, com mensagem em português, no mesmo lugar do erro da API;
   - o erro da API com nome de campo vai para embaixo do campo, que ganha `aria-invalid` e `aria-describedby`;
   - o foco vai para o primeiro campo com erro, rolando até ele;
   - erro sem campo na tela volta como texto, para o bloco do topo de sempre.
   Um campo entra nisso pelo atributo `data-field` (o `Input` põe sozinho, igual ao `name`). */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { CircleAlert } from "lucide-react";
import { ApiError, fieldLabel } from "@/shared/api/client";
import { MAX_AMOUNT, MAX_AMOUNT_MESSAGE } from "@/shared/lib/money";

type Errors = Record<string, string>;
const Ctx = createContext<Errors>({});

export function FormErrorsProvider({ errors, children }: { errors: Errors; children?: React.ReactNode }) {
  return <Ctx.Provider value={errors}>{children}</Ctx.Provider>;
}

export const errorId = (field: string) => `erro-${field.replace(/[^\w-]/g, "-")}`;

/* Props de acessibilidade de um campo com erro; para selects e áreas de texto que não usam o `Input`. */
export function useFieldError(field?: string) {
  const errors = useContext(Ctx);
  const message = field ? errors[field] : undefined;
  return {
    message,
    props: field
      ? {
          "data-field": field,
          ...(message ? { "aria-invalid": true as const, "aria-describedby": errorId(field) } : {}),
        }
      : {},
  };
}

export function FieldError({ field, message }: { field: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={errorId(field)} className="mt-1 flex items-start gap-1 text-sm text-destructive">
      <CircleAlert size={16} aria-hidden className="mt-0.5 shrink-0" />
      <span>{message}</span>
    </p>
  );
}

/* Mensagem da checagem local, igual à da API quando ela existe. */
export function localMessage(el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) {
  const v = el.validity;
  if (v.valid) return "";
  // `data-missing` troca a mensagem de obrigatório (ex.: caixinha "Conferi o preço", spec 059)
  if (v.valueMissing)
    return el.dataset.missing || (el instanceof HTMLSelectElement ? "Escolha uma opção." : "Preencha este campo.");
  const num = (s: string) => s.replace(".", ",");
  if (v.rangeUnderflow && "min" in el) return `O mínimo é ${num(el.min)}.`;
  // teto de dinheiro: a mesma mensagem da API (spec 043)
  if (v.rangeOverflow && "max" in el) return Number(el.max) === MAX_AMOUNT ? MAX_AMOUNT_MESSAGE : `O máximo é ${num(el.max)}.`;
  if (v.stepMismatch) return "Use no máximo 2 casas decimais.";
  if (v.badInput || v.typeMismatch) return "Valor em formato inválido.";
  if (v.tooLong) return "Texto longo demais.";
  return "Valor inválido.";
}

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
const isControl = (el: Element | null): el is Control =>
  el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement;

export function useFormErrors() {
  const ref = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [focusTick, setFocusTick] = useState(0);

  // depois de mostrar erros (envio ou API), foco e rolagem no primeiro campo marcado
  useEffect(() => {
    if (!focusTick) return;
    const first = ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (first) {
      first.scrollIntoView({ block: "center", behavior: "smooth" });
      first.focus({ preventScroll: true });
    }
  }, [focusTick]);

  const fieldOf = (el: Element) => el.getAttribute("data-field") || "";

  const checkAll = useCallback(() => {
    const found: Errors = {};
    for (const el of ref.current?.querySelectorAll("[data-field]") ?? []) {
      if (isControl(el) && !el.disabled) {
        const msg = localMessage(el);
        if (msg && !found[fieldOf(el)]) found[fieldOf(el)] = msg;
      }
    }
    return found;
  }, []);

  /* Erro da API: o que tem campo na tela vai para o campo; o resto volta como texto para o bloco do topo. */
  const report = useCallback((err: unknown): string => {
    if (!(err instanceof ApiError)) return err instanceof Error ? err.message : String(err);
    const onScreen: Errors = {};
    const general: string[] = [];
    for (const [key, msg] of Object.entries(err.fields)) {
      const el = key ? ref.current?.querySelector(`[data-field="${CSS.escape(key)}"]`) : null;
      if (el) onScreen[key] = msg;
      else general.push(key ? `${fieldLabel(key)}: ${msg}` : msg);
    }
    if (!Object.keys(err.fields).length) general.push(err.message);
    setErrors(onScreen);
    if (Object.keys(onScreen).length) setFocusTick((n) => n + 1);
    return general.join("\n");
  }, []);

  /* Erro de um campo que a tela conhece (ex.: linha de item da venda). */
  const setFieldErrors = useCallback((found: Errors) => {
    setErrors(found);
    if (Object.keys(found).length) setFocusTick((n) => n + 1);
  }, []);

  const clear = useCallback(() => setErrors({}), []);

  const formProps = useMemo(
    () => ({
      ref,
      noValidate: true,
      // ao sair do campo: confere só ele; erro corrigido some
      onBlur: (e: React.FocusEvent<HTMLFormElement>) => {
        const el = e.target;
        if (!isControl(el) || !el.hasAttribute("data-field")) return;
        const field = fieldOf(el);
        const msg = localMessage(el);
        setErrors((prev) => {
          if ((prev[field] || "") === msg || (!msg && !prev[field])) return prev;
          const next = { ...prev };
          if (msg) next[field] = msg;
          else delete next[field];
          return next;
        });
      },
      // enquanto digita: erro corrigido some na hora (spec 057); erro novo só aparece ao sair do campo
      onInput: (e: React.FormEvent<HTMLFormElement>) => {
        const el = e.target as Element;
        if (!isControl(el) || !el.hasAttribute("data-field")) return;
        if (localMessage(el)) return;
        const field = fieldOf(el);
        setErrors((prev) => {
          if (!(field in prev)) return prev;
          const next = { ...prev };
          delete next[field];
          return next;
        });
      },
      // ao enviar: checagem local antes do onSubmit da tela; com erro, o envio para aqui
      onSubmitCapture: (e: React.FormEvent<HTMLFormElement>) => {
        const found = checkAll();
        setErrors(found);
        if (Object.keys(found).length) {
          e.preventDefault();
          e.stopPropagation();
          setFocusTick((n) => n + 1);
        }
      },
    }),
    [checkAll],
  );

  return { errors, report, clear, setFieldErrors, formProps };
}
