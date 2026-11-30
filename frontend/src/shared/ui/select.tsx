"use client";
import * as React from "react";
import { FieldError, useFieldError } from "@/shared/components/form-errors";

/* Lista de escolha nativa com erro no próprio campo (spec 046), igual ao `Input`: a chave é `data-field` ou `name`. */
export function Select({ children, ...props }: React.ComponentProps<"select"> & { "data-field"?: string }) {
  const field = props["data-field"] ?? props.name;
  const { message, props: a11y } = useFieldError(field);
  return (
    <>
      <select className="aria-[invalid=true]:border-destructive" {...a11y} {...props}>
        {children}
      </select>
      {field && <FieldError field={field} message={message} />}
    </>
  );
}
