"use client";
import * as React from "react";
import { cn } from "@/shared/lib/utils";
import { errorId, FieldError, useFieldError } from "@/shared/components/form-errors";

/* Campo de texto. Com `name`, entra no erro por campo (spec 046): dentro de um formulário com `useFormErrors`, o erro
   daquele campo aparece embaixo dele, com `aria-invalid` e `aria-describedby`. `data-field` muda a chave quando o
   nome do campo na API é outro. */
export function Input({
  className,
  type,
  ...props
}: React.ComponentProps<"input"> & { "data-field"?: string }) {
  const field = props["data-field"] ?? props.name;
  const { message, props: a11y } = useFieldError(field);
  // descrição da tela (ex.: origem do preço, spec 059) e a do erro juntas, sem uma apagar a outra
  const describedBy = [message && field ? errorId(field) : "", props["aria-describedby"]].filter(Boolean).join(" ") || undefined;
  return (
    <>
      <input
        type={type}
        data-slot="input"
        className={cn(
          "flex h-11 sm:h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base shadow-xs focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50 aria-[invalid=true]:border-destructive",
          className,
        )}
        {...a11y}
        {...props}
        aria-describedby={describedBy}
      />
      {field && <FieldError field={field} message={message} />}
    </>
  );
}
