"use client";

import { useEffect, useRef } from "react";

/**
 * A form that was sent and then left (the screen it went to replaced it) is emptied, so that the next time it opens it
 * is blank: the app keeps screens alive in the background. A send that comes back with an error keeps what was typed.
 * Wrap the form's action with the returned function.
 */
export function useClearOnLeave(clear: () => void) {
  const sent = useRef(false);
  const latest = useRef(clear);

  useEffect(() => {
    latest.current = clear;
  });
  useEffect(
    () => () => {
      if (sent.current) {
        sent.current = false;
        latest.current();
      }
    },
    [],
  );

  return function track<S>(action: (previous: S, formData: FormData) => Promise<S>) {
    return async (previous: S, formData: FormData): Promise<S> => {
      sent.current = true;
      const result = await action(previous, formData);
      if (result && typeof result === "object" && "error" in result && (result as { error?: string }).error) {
        sent.current = false;
      }
      return result;
    };
  };
}
