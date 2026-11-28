"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { durations } from "./tokens";
import styles from "./ShimmerText.module.css";

/**
 * A process status: the text shimmers while it runs and, when it changes, the old one fades up and the new
 * one comes in (180 ms). `done` stops the shimmer. The caller puts it inside an aria-live region.
 */
export function ShimmerText({ text, done, className }: { text: string; done?: boolean; className?: string }) {
  const [shown, setShown] = useState(text);
  const swapping = text !== shown;

  useEffect(() => {
    if (text === shown) return;
    const timer = window.setTimeout(() => setShown(text), durations.textSwap);
    return () => window.clearTimeout(timer);
  }, [text, shown]);

  return <span className={cn(!done && "motion-shimmer", styles.text, swapping && styles.swap, className)}>{shown}</span>;
}
