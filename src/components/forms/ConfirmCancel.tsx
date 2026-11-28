"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";

/**
 * Cancel for a form with typing in it. It asks first, and only on "yes" clears what was filled in (`onDiscard`)
 * and leaves, so the next time the form opens it starts empty.
 */
export function ConfirmCancel({ href, onDiscard }: { href: string; onDiscard: () => void }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);

  if (!asking) {
    return (
      <Button type="button" variant="secondary" onClick={() => setAsking(true)}>
        Cancelar
      </Button>
    );
  }

  return (
    <div role="alertdialog" aria-label="Confirmar o cancelamento" className="flex w-full flex-col gap-2 rounded-2xl border border-border p-3">
      <p className="text-sm font-semibold">Você tem certeza? O que foi preenchido será apagado.</p>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="destructive"
          size="sm"
          onClick={() => {
            onDiscard();
            setAsking(false);
            router.push(href);
          }}
        >
          Sim, apagar
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setAsking(false)}>
          Continuar preenchendo
        </Button>
      </div>
    </div>
  );
}
