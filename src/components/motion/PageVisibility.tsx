"use client";

import { useEffect } from "react";

/** Marks the page while the tab is hidden, so CSS loops (lights, shines, aurora) pause until it comes back. */
export function PageVisibility() {
  useEffect(() => {
    const sync = () => {
      if (document.hidden) document.documentElement.dataset.hidden = "";
      else delete document.documentElement.dataset.hidden;
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);
  return null;
}
