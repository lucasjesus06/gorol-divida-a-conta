"use client";

import { useEffect, useRef, useState } from "react";
import { formatCents } from "@/domain/money";
import { easeOutCubic } from "./tokens";

/** A money result that counts up once, when it first shows (900 ms); afterwards it follows the value as it is. */
export function CountUp({ cents }: { cents: number }) {
  const [counted, setCounted] = useState<number | null>(0);
  const target = useRef(cents);

  useEffect(() => {
    target.current = cents;
  }, [cents]);

  useEffect(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const progress = reduce ? 1 : Math.min(1, (now - start) / 900);
      setCounted(progress < 1 ? Math.round(target.current * easeOutCubic(progress)) : null);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, []);

  return <>{formatCents(counted ?? cents)}</>;
}
