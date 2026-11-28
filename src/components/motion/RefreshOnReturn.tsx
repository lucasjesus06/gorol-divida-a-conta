"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Coming back to the tab brings the screen up to date (new requests to join, payments). There is no polling
 * and no real time: only this refresh and the next navigation.
 */
export function RefreshOnReturn() {
  const router = useRouter();
  useEffect(() => {
    const onVisibility = () => {
      if (!document.hidden) router.refresh();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [router]);
  return null;
}
