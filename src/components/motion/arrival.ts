/**
 * How the next screen should arrive. The screen that starts a navigation with its own animation (the login
 * dive, accepting the terms) leaves the kind here, and the screen that arrives reads it once.
 */
export type ArrivalKind = "warp" | "terms" | "morph" | "created";
/** `id` says which outing was just created, for its header to receive the flying icon. */
export type Arrival = { kind: ArrivalKind; at: number; id?: string };
/** The mark as read by the arriving screen, with how long ago the previous screen left it. */
export type ReadArrival = Arrival & { elapsed: number };

const KEY = "gorole:arrival";
/** A left-over mark older than this is not about the navigation happening now. */
const VALID_MS = 4000;

export function markArrival(kind: ArrivalKind, id?: string) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ kind, at: Date.now(), id } satisfies Arrival));
  } catch {
    return;
  }
}

export function clearArrival() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    return;
  }
}

export function peekArrival(): ReadArrival | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const raw = sessionStorage.getItem(KEY);
    const arrival = raw ? (JSON.parse(raw) as Arrival) : null;
    const elapsed = arrival ? Date.now() - arrival.at : Infinity;
    return arrival && elapsed < VALID_MS ? { ...arrival, elapsed: Math.max(0, elapsed) } : null;
  } catch {
    return null;
  }
}
