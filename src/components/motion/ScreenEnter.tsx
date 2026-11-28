"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { clearArrival, peekArrival, type ReadArrival } from "./arrival";
import "./ScreenEnter.css";

const ArrivalContext = createContext<ReadArrival | null>(null);

/** How the current screen arrived, for parts that continue the previous animation (the lights, the flash). */
export function useArrival() {
  return useContext(ArrivalContext);
}

/**
 * Every screen arrives the same way: it grows from .92, comes out of focus and its blocks rise one after the
 * other. It is mounted again on each navigation (by the template of the app, or by the page that uses it).
 */
export function ScreenEnter({ children, className }: { children: ReactNode; className?: string }) {
  // Read once, when the screen mounts: the mark belongs to this navigation only.
  const [arrival] = useState(peekArrival);
  useEffect(() => clearArrival(), []);

  return (
    <ArrivalContext.Provider value={arrival}>
      {arrival?.kind === "warp" && (
        <div aria-hidden className="se-flash" style={{ animationDelay: `-${arrival.elapsed}ms` }} />
      )}
      <div data-arrival={arrival?.kind} className={cn("motion-screen motion-behind", className)}>
        {children}
      </div>
    </ArrivalContext.Provider>
  );
}
