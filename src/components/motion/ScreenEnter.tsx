"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { clearArrival, peekArrival, type ReadArrival } from "./arrival";
import styles from "./ScreenEnter.module.css";

const ArrivalContext = createContext<ReadArrival | null>(null);

/** How the current screen arrived, for parts that continue the previous animation (the lights, the flash). */
export function useArrival() {
  return useContext(ArrivalContext);
}

function Screen({ children, className }: { children: ReactNode; className?: string }) {
  // Read once, when the screen mounts: the mark belongs to this navigation only.
  const [arrival] = useState(peekArrival);
  useEffect(() => clearArrival(), []);

  return (
    <ArrivalContext.Provider value={arrival}>
      {arrival?.kind === "warp" && (
        <div aria-hidden className={styles.flash} style={{ animationDelay: `-${arrival.elapsed}ms` }} />
      )}
      <div data-arrival={arrival?.kind} className={cn("motion-screen motion-behind", className)}>
        {children}
      </div>
    </ArrivalContext.Provider>
  );
}

/**
 * Every screen arrives the same way: it grows from .92, comes out of focus and its blocks rise one after the
 * other. The screen is remounted on each new address, so the arrival plays again on every navigation.
 */
export function ScreenEnter({ children, className }: { children: ReactNode; className?: string }) {
  const pathname = usePathname();
  return (
    <Screen key={pathname} className={className}>
      {children}
    </Screen>
  );
}
