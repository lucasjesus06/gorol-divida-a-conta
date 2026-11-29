"use client";

import { useActionState } from "react";
import { ActionDialog } from "@/components/motion/ActionDialog";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field-styles";
import { DELETE_CONFIRMATION } from "@/domain/account-deletion";
import { deleteAccountAction, type DeleteAccountState } from "./actions";

/** The reasons that stop the deletion come first; the form only appears when there is none. */
export function DeleteAccountForm({ blockers }: { blockers: string[] }) {
  const [state, action, pending] = useActionState<DeleteAccountState, FormData>(deleteAccountAction, {});

  if (blockers.length > 0) {
    return (
      <div className="flex flex-col gap-2 text-sm">
        <p className="font-semibold">Ainda não dá para excluir:</p>
        <ul className="list-disc pl-5 text-muted-foreground">
          {blockers.map((blocker) => (
            <li key={blocker}>{blocker}</li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <ActionDialog label="Excluir minha conta" title="Excluir sua conta?" variant="destructive" className="self-start">
      <form action={action} className="flex flex-col gap-3">
        <label className="flex flex-col gap-2 text-sm font-medium">
          Para confirmar, digite {DELETE_CONFIRMATION}
          <input name="confirmation" required autoComplete="off" className={inputClass} />
        </label>
        {state.error && (
          <p role="alert" className="text-sm text-destructive">
            {state.error}
          </p>
        )}
        <Button type="submit" variant="destructive" loading={pending}>
          Excluir minha conta
        </Button>
      </form>
    </ActionDialog>
  );
}
