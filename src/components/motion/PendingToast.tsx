"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { takePendingToast } from "./pending-toast";
import { useToast } from "./Toast";
import { haptics } from "./tokens";

/** Shows, on the screen that arrives, the result an action left before leaving the previous one. */
export function PendingToast() {
  const pathname = usePathname();
  const toast = useToast();
  useEffect(() => {
    const text = takePendingToast();
    if (text) toast({ text, vibrate: haptics.success });
  }, [pathname, toast]);
  return null;
}
