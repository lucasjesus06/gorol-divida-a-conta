"use client";

import { useState, useTransition } from "react";
import { Dialog } from "@/components/motion/Overlay";
import { Button } from "@/components/ui/button";
import type { ReleaseNote } from "@/domain/release-notes";
import { markReleaseNoteSeenAction } from "./release-note-actions";

/** "Novidades": shown once after an update. Closing it in any way (Entendi, Esc, outside) counts as seen. */
export function ReleaseNoteDialog({ note }: { note: ReleaseNote }) {
  const [open, setOpen] = useState(true);
  const [, startTransition] = useTransition();

  function close() {
    if (!open) return;
    setOpen(false);
    startTransition(async () => {
      await markReleaseNoteSeenAction(note.id);
    });
  }

  return (
    <Dialog open={open} onClose={close} title={note.title}>
      <p className="text-xs font-semibold uppercase tracking-[.06em] text-primary-glow">Novidades</p>
      <ul className="flex w-full flex-col gap-2 text-left text-sm leading-[1.45]">
        {note.items.map((item) => (
          <li key={item} className="flex gap-2">
            <span aria-hidden className="text-primary-glow">
              ✦
            </span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
      <Button type="button" variant="hero" className="mt-2 h-12 w-full text-[15px]" onClick={close}>
        Entendi
      </Button>
    </Dialog>
  );
}
