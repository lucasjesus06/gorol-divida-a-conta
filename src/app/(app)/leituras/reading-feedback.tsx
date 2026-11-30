"use client";

import { useState } from "react";
import { haptic } from "@/components/motion/haptics";
import { haptics } from "@/components/motion/tokens";
import { Button } from "@/components/ui/button";
import type { OcrWrongPart } from "@/domain/ocr-reading";
import { cn } from "@/lib/utils";
import { rateNoteReadingAction } from "./actions";

const partLabels: Record<OcrWrongPart, string> = { total: "Total", items: "Itens", place: "Nome do lugar" };

/**
 * "A leitura acertou?": one tap after a note is read, to learn where the reader goes wrong. Answering is optional and
 * never blocks the form.
 */
export function ReadingFeedback({ readingId }: { readingId: string }) {
  const [stage, setStage] = useState<"ask" | "what" | "done">("ask");
  const [parts, setParts] = useState<OcrWrongPart[]>([]);

  function send(rating: "good" | "bad", wrongParts: OcrWrongPart[]) {
    setStage("done");
    haptic(haptics.select);
    void rateNoteReadingAction({ readingId, rating, wrongParts });
  }

  if (stage === "done") {
    return <p className="text-xs text-muted-foreground">Obrigado! Isso ajuda a melhorar a leitura.</p>;
  }
  if (stage === "what") {
    return (
      <div className="flex flex-col gap-2 text-xs">
        <span className="text-muted-foreground">O que veio errado?</span>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(partLabels) as OcrWrongPart[]).map((part) => (
            <button
              key={part}
              type="button"
              aria-pressed={parts.includes(part)}
              className={cn("rounded-full border px-3 py-1", parts.includes(part) ? "border-primary bg-primary/15 text-primary-glow" : "border-border")}
              onClick={() => setParts((current) => (current.includes(part) ? current.filter((each) => each !== part) : [...current, part]))}
            >
              {partLabels[part]}
            </button>
          ))}
          <Button type="button" size="sm" variant="secondary" onClick={() => send("bad", parts)}>
            Enviar
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <span>A leitura acertou?</span>
      <button type="button" aria-label="Sim, acertou" className="rounded-full border border-border px-3 py-1" onClick={() => send("good", [])}>
        👍
      </button>
      <button type="button" aria-label="Não, errou" className="rounded-full border border-border px-3 py-1" onClick={() => setStage("what")}>
        👎
      </button>
    </div>
  );
}
