"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { haptic } from "@/components/motion/haptics";
import { Sheet } from "@/components/motion/Overlay";
import { haptics } from "@/components/motion/tokens";
import { Button } from "@/components/ui/button";
import { savePendingDocument } from "@/lib/pending-document";
import { cn } from "@/lib/utils";
import { ActionRow } from "./ActionRow";
import "./ExpenseFab.css";

/**
 * The expense button in the middle of an open outing and its "Nova despesa" sheet. Who can register expenses
 * (a payer) launches one; anyone opens a bill or reads a receipt; the rest asks to become a payer.
 */
const subscribe = () => () => {};

export function ExpenseFab({ outingId, canRegister, attention }: { outingId: string; canRegister: boolean; /** No expense yet: the button pulses twice to be found. */ attention: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  // The button lives on the page body, so the screen arrival (a transform) never moves it off its place.
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);

  const button = (
    <div className={cn("fab-wrap", attention && "fab-attention")}>
      <button
        type="button"
        className={cn("fab", open && "fab-open")}
        aria-label="Lançar despesa"
        aria-haspopup="dialog"
        onClick={() => {
          haptic(haptics.tap);
          setOpen(true);
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden>
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
      <span aria-hidden className="fab-label">
        Despesa
      </span>
    </div>
  );

  return (
    <>
      {mounted && createPortal(button, document.body)}
      <Sheet open={open} onClose={() => setOpen(false)} title="Nova despesa">
        <p className="text-center text-sm leading-[1.45] text-muted-foreground">Como você quer lançar?</p>
        {canRegister ? (
          <ActionRow href={`/roles/${outingId}/despesas/nova`} icon="🧾" title="Lançar despesa" description="Valor, quem pagou e como dividir" highlight />
        ) : (
          <ActionRow href={`/roles/${outingId}/despesas/pedir`} icon="🙋" title="Pedir para virar pagante" description="O dono do rolê aprova e você passa a lançar" highlight />
        )}
        <ActionRow icon="📸" title="Foto da notinha" description="A gente lê e monta o rascunho para você revisar" onClick={() => file.current?.click()} />
        <ActionRow href={`/roles/${outingId}/contas/nova`} icon="🍽️" title="Conta por consumo" description="Cada um marca o que consumiu" />
        {canRegister && <ActionRow href={`/roles/${outingId}/despesas/lista`} icon="📋" title="Lista de despesas" description="Várias de uma vez, divididas depois" />}
        <input
          ref={file}
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          className="sr-only"
          tabIndex={-1}
          aria-label="Foto da notinha"
          onChange={async (event) => {
            const chosen = event.target.files?.[0];
            if (!chosen) return;
            await savePendingDocument(chosen);
            router.push(`/roles/${outingId}/contas/nova?documento=1`);
          }}
        />
        <Button type="button" variant="ghost" className="h-11" onClick={() => setOpen(false)}>
          Cancelar
        </Button>
      </Sheet>
    </>
  );
}
