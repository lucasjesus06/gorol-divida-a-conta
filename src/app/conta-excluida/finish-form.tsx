"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { finishDeletionAction, type FinishDeletionState } from "./actions";

export function FinishDeletionForm() {
  const [state, action, pending] = useActionState<FinishDeletionState, FormData>(finishDeletionAction, {});

  return (
    <form action={action} className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">Seus dados já foram apagados. Falta só encerrar o seu acesso.</p>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        Concluir a exclusão
      </Button>
    </form>
  );
}
