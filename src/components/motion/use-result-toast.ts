"use client";

import { useEffect } from "react";
import { useToast } from "./Toast";
import { haptics } from "./tokens";

/**
 * Tells the result of an action that keeps the person on the screen: a toast with the success text the form
 * already had, or a vibration when the server refuses (the message stays next to the field).
 */
export function useResultToast<T extends { error?: string }>(state: T, success: (state: T) => string | null) {
  const toast = useToast();
  useEffect(() => {
    if (state.error) {
      toast({ text: state.error, vibrate: haptics.error });
      return;
    }
    const text = success(state);
    if (text) toast({ text, vibrate: haptics.tap });
    // Only a new answer from the server tells something.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
}
