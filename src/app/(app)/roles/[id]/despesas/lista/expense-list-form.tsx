"use client";

import { useActionState, useRef, useState } from "react";
import { ConfirmCancel } from "@/components/forms/ConfirmCancel";
import { ItemInput } from "@/components/items/ItemInput";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field-styles";
import { useClearOnLeave } from "@/lib/use-clear-on-leave";
import { saveExpenseListAction, type ExpenseFormState } from "../actions";

const START_ROWS = 5;

export function ExpenseListForm({ outingId, cancelHref, itemHistory }: { outingId: string; cancelHref: string; itemHistory: string[] }) {
  const form = useRef<HTMLFormElement>(null);
  const [rows, setRows] = useState(START_ROWS);
  const clear = () => {
    form.current?.reset();
    setRows(START_ROWS);
  };
  const track = useClearOnLeave(clear);
  const [state, action, pending] = useActionState<ExpenseFormState, FormData>(track(saveExpenseListAction), {});

  return (
    <form ref={form} action={action} className="flex flex-col gap-4">
      <input type="hidden" name="outingId" value={outingId} />
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-medium">Uma despesa por linha: descrição e valor</legend>
        {Array.from({ length: rows }, (_, row) => (
          <div key={row} className="grid grid-cols-[1fr_6.5rem] gap-2">
            <ItemInput name="description" placeholder="Ex.: Carne" maxLength={120} history={itemHistory} ariaLabel={`Descrição da despesa ${row + 1}`} />
            <input name="value" placeholder="R$" inputMode="decimal" className={inputClass} aria-label={`Valor da despesa ${row + 1}`} />
          </div>
        ))}
        <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => setRows((current) => current + 1)}>
          Adicionar linha
        </Button>
      </fieldset>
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
        <ConfirmCancel href={cancelHref} onDiscard={clear} />
      </div>
    </form>
  );
}
