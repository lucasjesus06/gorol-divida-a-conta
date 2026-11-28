import { X } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import "./SheetPage.css";

/**
 * A form opened by its own address, shown as a full-height sheet over the outing: it comes up with the sheet
 * curve and closes back to where it came from.
 */
export function SheetPage({ title, closeHref, children, short }: { title: string; closeHref: string; children: ReactNode; /** A short form: the sheet only as tall as its content. */ short?: boolean }) {
  return (
    <section aria-labelledby="sheet-page-title" className={cn("sheet-page", short && "sheet-page-short")}>
      <span aria-hidden className="sheet-page-grab" />
      <header className="sheet-page-head">
        <h1 id="sheet-page-title">{title}</h1>
        <Link href={closeHref} aria-label="Fechar" title="Fechar" className="sheet-page-close">
          <X className="size-5" />
        </Link>
      </header>
      {children}
    </section>
  );
}
