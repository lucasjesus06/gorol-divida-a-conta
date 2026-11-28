"use client";

import { useEffect } from "react";

/** The app's service worker is what receives documents shared from other apps, so it is registered as soon as the app opens. */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);
  return null;
}
