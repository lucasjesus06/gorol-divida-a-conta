"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Dialog } from "@/components/motion/Overlay";
import { Button } from "@/components/ui/button";

/**
 * Cancel for a form with typing in it. It asks first in a dialog, and only on "yes" clears what was filled in (`onDiscard`)
 * and leaves, so the next time the form opens it starts empty.
 */
export function ConfirmCancel({ href, onDiscard }: { href: string; onDiscard: () => void }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);

  return (
    <>
      <Button type="button" variant="secondary" aria-haspopup="dialog" onClick={() => setAsking(true)}>
        Cancelar
      </Button>
      <Dialog open={asking} onClose={() => setAsking(false)} title="Cancelar?" destructive>
        <p className="text-sm leading-[1.45] text-muted-foreground">Você tem certeza? O que foi preenchido será apagado.</p>
        <div className="mt-2.5 grid w-full grid-cols-2 gap-2.5">
          <Button type="button" variant="secondary" className="h-12 text-[15px]" onClick={() => setAsking(false)}>
            Continuar preenchendo
          </Button>
          <Button
            type="button"
            variant="destructive"
            className="h-12 text-[15px]"
            onClick={() => {
              onDiscard();
              setAsking(false);
              router.push(href);
            }}
          >
            Sim, apagar
          </Button>
        </div>
      </Dialog>
    </>
  );
}
