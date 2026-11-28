"use client";

import { create } from "qrcode";
import { useMemo } from "react";
import { cn } from "@/lib/utils";
import "./QrReveal.css";

/**
 * A QR code drawn module by module from its text, in a diagonal wave (8 ms × (row + column)). Without `text`
 * it shows the dashed placeholder.
 */
export function QrReveal({ text, label, placeholder = "O QR code aparece aqui" }: { text: string | null; label: string; placeholder?: string }) {
  const modules = useMemo(() => {
    if (!text) return null;
    const { size, data } = create(text, { errorCorrectionLevel: "M" }).modules;
    return { size, cells: Array.from({ length: size * size }, (_, index) => data[index] === 1) };
  }, [text]);

  return (
    <div className={cn("qr-wrap", modules && "qr-generated")}>
      {modules ? (
        <div key={text} role="img" aria-label={label} className="qr-grid" style={{ gridTemplateColumns: `repeat(${modules.size}, 1fr)` }}>
          {modules.cells.map((on, index) => (
            <i key={index} className={on ? undefined : "qr-off"} style={{ ["--k" as string]: Math.floor(index / modules.size) + (index % modules.size) }} />
          ))}
        </div>
      ) : (
        <div className="qr-placeholder">{placeholder}</div>
      )}
    </div>
  );
}
