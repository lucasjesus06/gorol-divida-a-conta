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
 * (a payer) launches one or reads a note into one; the rest asks to become a payer, and a guest is invited to create an account first.
 */
const subscribe = () => () => {};

export function ExpenseFab({
  outingId,
  canRegister,
  isGuest,
  attention,
}: {
  outingId: string;
  canRegister: boolean;
  /** Temporary access, without an account: becoming a payer needs an account first. */
  isGuest: boolean;
  /** No expense yet: the button pulses twice to be found. */
  attention: boolean;
}) {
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
        <span aria-hidden className="fab-sheen" />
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
        ) : isGuest ? (
          <ActionRow href="/pedir-acesso" icon="🙋" title="Criar conta para lançar despesas" description="Com conta você guarda sua chave Pix e o histórico" highlight />
        ) : (
          <ActionRow href={`/roles/${outingId}/despesas/pedir`} icon="🙋" title="Pedir para virar pagante" description="O dono do rolê aprova e você passa a lançar" highlight />
        )}
        {canRegister && <ActionRow icon="📸" title="Ler notinha" description="A gente lê o valor (e os itens, se tiver) para você conferir" onClick={() => file.current?.click()} />}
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
            router.push(`/roles/${outingId}/despesas/nova?documento=1`);
          }}
        />
        <Button type="button" variant="ghost" className="h-11" onClick={() => setOpen(false)}>
          Cancelar
        </Button>
      </Sheet>
    </>
  );
}
