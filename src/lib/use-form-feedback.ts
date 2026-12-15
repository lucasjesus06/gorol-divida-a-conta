"use client";

import { useRef, useState, type FormEvent, type RefObject } from "react";

/**
 * React empties a form when its action finishes, even when the action refused what was typed. A refused form must keep
 * everything the person typed, so that reset is cancelled; only `reset` (cancel, or leaving after a send that worked)
 * empties it. Give `onReset` to the form.
 */
export function useKeepTyped(form: RefObject<HTMLFormElement | null>) {
  const allowed = useRef(false);
  return {
    onReset(event: FormEvent<HTMLFormElement>) {
      if (!allowed.current) event.preventDefault();
    },
    reset() {
      allowed.current = true;
      try {
        form.current?.reset();
      } finally {
        allowed.current = false;
      }
    },
  };
}

/**
 * The refusal of the last send, shown until the person changes something: a correction made, the notice goes away.
 * A new refusal shows again. Call `edited` from the form's input handler.
 */
export function useErrorUntilEdited<S extends { error?: string }>(state: S): { error: string | undefined; edited: () => void } {
  const [hiddenFor, setHiddenFor] = useState<S | null>(null);
  return { error: hiddenFor === state ? undefined : state.error, edited: () => setHiddenFor(state) };
}
