"use client";

import { useActionState, useEffect, useId, useState } from "react";
import { haptic } from "@/components/motion/haptics";
import { Dialog } from "@/components/motion/Overlay";
import { clearPendingToast, markPendingToast } from "@/components/motion/pending-toast";
import { haptics } from "@/components/motion/tokens";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field-styles";
import { formatCents } from "@/domain/money";
import { grantAmnestyAction, type AmnestyFormState } from "./actions";

type Row = { expenseId: string; description: string; outingName: string; remainingCents: number };

const money = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

export function AmnestyForm({ debtorId, debtorName, rows, idempotencyKey }: { debtorId: string; debtorName: string; rows: Row[]; idempotencyKey: string }) {
  const [state, action, pending] = useActionState<AmnestyFormState, FormData>(grantAmnestyAction, {});
  const [asking, setAsking] = useState(false);
  const [handled, setHandled] = useState(state);
  const formId = useId();

  // A refusal closes the dialog and shows the message on the form.
  if (state !== handled) {
    setHandled(state);
    if (state.error) setAsking(false);
  }

  useEffect(() => {
    if (state.error) {
      clearPendingToast();
      haptic(haptics.error);
    }
  }, [state]);

  return (
    <form id={formId} action={action} onSubmit={() => markPendingToast(`Dívida perdoada. ${debtorName} vai ser avisado(a).`)} className="flex flex-col gap-5">
      <input type="hidden" name="debtorId" value={debtorId} />
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <ul className="flex flex-col gap-3">
        {rows.map((row) => (
          <li key={row.expenseId} className="card-surface grid grid-cols-[1fr_6.5rem] items-center gap-3 p-4">
            <label className="flex min-w-0 items-start gap-3 text-sm">
              <input type="checkbox" name="expense" value={row.expenseId} className="mt-1" />
              <span className="flex min-w-0 flex-col">
                <span className="truncate font-semibold">{row.description}</span>
                <span className="text-xs text-muted-foreground">
                  {row.outingName} · resta {formatCents(row.remainingCents)}
                </span>
              </span>
            </label>
            <input name={`amount_${row.expenseId}`} defaultValue={money(row.remainingCents)} inputMode="decimal" className={inputClass} aria-label={`Quanto perdoar de ${row.description}`} />
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">
        Perdoar não tem volta: o valor sai do que {debtorName} deve a você, fica registrado no histórico e {debtorName} é avisado(a).
      </p>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="button" variant="hero" size="lg" aria-haspopup="dialog" onClick={() => setAsking(true)}>
        Perdoar o que marquei
      </Button>
      <Dialog open={asking} onClose={() => !pending && setAsking(false)} title="Perdoar a dívida?" destructive>
        <p className="text-sm leading-[1.45] text-muted-foreground">
          Perdoar não tem volta: o valor sai do que {debtorName} deve a você, fica registrado no histórico e {debtorName} é avisado(a).
        </p>
        <div className="mt-2.5 grid w-full grid-cols-2 gap-2.5">
          <Button type="button" variant="secondary" className="h-12 text-[15px]" disabled={pending} onClick={() => setAsking(false)}>
            Cancelar
          </Button>
          <Button type="submit" form={formId} variant="hero" className="h-12 text-[15px]" loading={pending}>
            Perdoar
          </Button>
        </div>
      </Dialog>
    </form>
  );
}
