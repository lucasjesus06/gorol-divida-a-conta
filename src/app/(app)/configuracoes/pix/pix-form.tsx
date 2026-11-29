"use client";

import { useActionState, useEffect, useRef } from "react";
import { haptic } from "@/components/motion/haptics";
import { haptics } from "@/components/motion/tokens";
import { PIX_EXPLANATION, PixFields } from "@/components/pix/PixFields";
import { Button } from "@/components/ui/button";
import { addPixKeyAction, removePixKeyAction, setDefaultPixKeyAction, type PixState } from "./actions";

export function AddPixKeyForm({ first }: { first: boolean }) {
  const [state, action, pending] = useActionState<PixState, FormData>(addPixKeyAction, {});
  const form = useRef<HTMLFormElement>(null);

  // A refused key shakes the fields.
  useEffect(() => {
    if (!state.error) return;
    haptic(haptics.error);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    form.current?.animate(
      [{ transform: "none" }, { transform: "translateX(-7px)", offset: 0.2 }, { transform: "translateX(7px)", offset: 0.4 }, { transform: "translateX(-5px)", offset: 0.6 }, { transform: "translateX(4px)", offset: 0.8 }, { transform: "none" }],
      { duration: 450, easing: "ease" },
    );
  }, [state]);

  return (
    <form ref={form} action={action} className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{PIX_EXPLANATION}</p>
      <PixFields describedBy={state.error ? "pix-erro" : undefined} />
      {state.error && (
        <p id="pix-erro" role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" loading={pending}>
        {first ? "Salvar chave Pix" : "Adicionar chave"}
      </Button>
    </form>
  );
}

export function PixKeyRow({ id, label, display, isDefault }: { id: string; label: string; display: string; isDefault: boolean }) {
  const [chosen, choose, choosing] = useActionState<PixState, FormData>(setDefaultPixKeyAction, {});
  const [removed, remove, removing] = useActionState<PixState, FormData>(removePixKeyAction, {});
  const error = chosen.error ?? removed.error;

  return (
    <li className="flex flex-col gap-2 rounded-2xl border border-border p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 flex-col">
          <span className="text-xs text-muted-foreground">{label}</span>
          <span className="truncate font-semibold">{display}</span>
        </span>
        {isDefault && <span className="shrink-0 rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold text-primary-glow">Em uso</span>}
      </div>
      <div className="flex gap-2">
        {!isDefault && (
          <form action={choose}>
            <input type="hidden" name="keyId" value={id} />
            <Button type="submit" size="sm" variant="secondary" disabled={choosing}>
              Usar esta
            </Button>
          </form>
        )}
        <form action={remove}>
          <input type="hidden" name="keyId" value={id} />
          <Button type="submit" size="sm" variant="ghost" disabled={removing}>
            Remover
          </Button>
        </form>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </li>
  );
}
