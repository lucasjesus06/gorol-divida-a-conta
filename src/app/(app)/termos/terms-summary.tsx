"use client";

import { useState } from "react";
import { TermsText } from "@/components/legal/TermsText";
import { Sheet } from "@/components/motion/Overlay";
import { termsSections } from "@/content/terms";

const firstSentence = (text: string) => text.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? text;

/** The terms in one line per section, with the full text a tap away. */
export function TermsSummary() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <ul className="glass flex flex-col gap-3 rounded-[28px] p-4">
        {termsSections.map((section) => (
          <li key={section.title} className="flex gap-2.5 text-sm leading-[1.45]">
            <i aria-hidden className="mt-1.5 size-2 flex-none rotate-45 rounded-[2px] bg-mint" />
            <span>{firstSentence(section.paragraphs[0] ?? section.title)}</span>
          </li>
        ))}
        <li>
          <button type="button" onClick={() => setOpen(true)} className="min-h-11 text-sm font-semibold text-primary-glow" aria-haspopup="dialog">
            Ler os termos completos
          </button>
        </li>
      </ul>
      <Sheet open={open} onClose={() => setOpen(false)} title="Termos de uso">
        <TermsText />
      </Sheet>
    </>
  );
}
