"use client";
import { useState } from "react";
import { api } from "@/shared/api/client";
import { ConfirmDialog } from "@/shared/components/confirm-dialog";
import { type Supply } from "@/features/supplies/types";

/* "Acabou" (spec 062): tira 1 do saldo do insumo usado até o fim. Vai junto o saldo que a tela mostrava: se ele
   mudou, o backend recusa, e um clique repetido não tira dois. */
export function FinishSupplyDialog({
  supply,
  done,
  cancel,
}: {
  supply: Supply;
  done: (message: string) => void;
  cancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const left = supply.quantity - 1;
  async function confirm() {
    setBusy(true);
    setError("");
    try {
      await api("supply-movements/finish", {
        method: "POST",
        body: JSON.stringify({ supply: supply.id, expected_quantity: supply.quantity }),
      });
      done(left ? `${supply.name}: saldo agora é ${left} ${supply.unit}.` : `${supply.name} acabou. Hora de comprar.`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }
  return (
    <ConfirmDialog
      open
      title={`Acabou: ${supply.name}?`}
      confirmLabel="Acabou"
      busy={busy}
      error={error}
      onConfirm={() => void confirm()}
      onCancel={cancel}
    >
      <p>
        Sai 1 {supply.unit} do saldo: de {supply.quantity} para {left}. O caixa não muda, porque a despesa já entrou
        quando a compra foi paga.
      </p>
    </ConfirmDialog>
  );
}
