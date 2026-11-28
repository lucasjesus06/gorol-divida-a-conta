"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import "./NavIndicator.css";

/**
 * The marker of the current place in a menu: it slides (.5s spring) to the link marked as current, along the
 * bottom bar or down the side menu. It lives inside the menu and only reads where the current link is.
 */
export function NavIndicator({ direction }: { direction: "horizontal" | "vertical" }) {
  const pathname = usePathname();
  const marker = useRef<HTMLSpanElement>(null);
  const [box, setBox] = useState<{ x: number; y: number; width: number; height: number } | null>(null);

  useLayoutEffect(() => {
    const nav = marker.current?.parentElement;
    const current = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !current) {
      setBox(null);
      return;
    }
    const measure = () => setBox({ x: current.offsetLeft, y: current.offsetTop, width: current.offsetWidth, height: current.offsetHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [pathname]);

  return (
    <span
      ref={marker}
      aria-hidden
      className={cn("nav-indicator", `nav-indicator-${direction}`, !box && "nav-indicator-off")}
      style={box ? (direction === "horizontal" ? { transform: `translateX(${box.x + box.width / 2 - 12}px)` } : { transform: `translateY(${box.y}px)`, height: box.height, width: box.width }) : undefined}
    />
  );
}
