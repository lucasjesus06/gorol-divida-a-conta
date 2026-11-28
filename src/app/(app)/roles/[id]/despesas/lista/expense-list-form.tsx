"use client";

import { useActionState, useRef } from "react";
import { ConfirmCancel } from "@/components/forms/ConfirmCancel";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field-styles";
import { useClearOnLeave } from "@/lib/use-clear-on-leave";
import { saveExpenseListAction, type ExpenseFormState } from "../actions";

export function ExpenseListForm({ outingId, cancelHref }: { outingId: string; cancelHref: string }) {
  const form = useRef<HTMLFormElement>(null);
  const track = useClearOnLeave(() => form.current?.reset());
  const [state, action, pending] = useActionState<ExpenseFormState, FormData>(track(saveExpenseListAction), {});

  return (
    <form ref={form} action={action} className="flex flex-col gap-4">
      <input type="hidden" name="outingId" value={outingId} />
      <label className="flex flex-col gap-2 text-sm font-medium">
        Uma despesa por linha: descrição e valor
        <textarea name="list" required rows={8} placeholder={"Carne 120,50\nGelo e carvão 35\nCerveja 90"} className={inputClass} />
      </label>
      <p className="text-sm text-muted-foreground">Você aparece como quem pagou, com a data de hoje. As despesas ficam anotadas &quot;sem divisão&quot;: depois você abre cada uma e escolhe quem participou.</p>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" className="flex-1" disabled={pending}>
          Anotar despesas
        </Button>
        <ConfirmCancel href={cancelHref} onDiscard={() => form.current?.reset()} />
      </div>
    </form>
  );
}
