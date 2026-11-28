"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { haptic } from "./haptics";
import { haptics } from "./tokens";
import "./SegmentedNav.css";

export type Segment = { key: string; label: string; href: string };

/**
 * A segmented control whose gradient indicator slides to the current item (transform and width, .5s spring).
 * The items are links, so the address keeps the state; the arrows move between them.
 */
export function SegmentedNav({ items, current, label, className, enter }: { items: Segment[]; current: string; label: string; className?: string; /** Items come in from the right, 50 ms apart from 240 ms (the outing tabs). */ enter?: boolean }) {
  const list = useRef<HTMLDivElement>(null);
  const [indicator, setIndicator] = useState<{ x: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const element = list.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(current)}"]`);
    if (!element) return;
    const measure = () => setIndicator({ x: element.offsetLeft, width: element.offsetWidth });
    measure();
    element.scrollIntoView({ block: "nearest", inline: "nearest" });
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [current]);

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    const links = [...(list.current?.querySelectorAll<HTMLAnchorElement>("a") ?? [])];
    const index = links.findIndex((link) => link === document.activeElement);
    const next = links[(index + (event.key === "ArrowRight" ? 1 : links.length - 1)) % links.length];
    event.preventDefault();
    next?.focus();
    next?.click();
  }

  return (
    <nav aria-label={label} className={cn("segmented", enter && "segmented-enter", className)}>
      <div ref={list} className="segmented-list scrollbar-none" onKeyDown={onKeyDown}>
        <span aria-hidden className="segmented-indicator" style={indicator ? { transform: `translateX(${indicator.x}px)`, width: indicator.width } : { opacity: 0 }} />
        {items.map((item, index) => (
          <Link
            key={item.key}
            data-key={item.key}
            href={item.href}
            scroll={false}
            aria-current={item.key === current ? "page" : undefined}
            className="segmented-item"
            style={{ ["--i" as string]: index }}
            onClick={() => haptic(haptics.select)}
          >
            {item.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
