/**
 * How the next screen should arrive. The screen that starts a navigation with its own animation (the login
 * dive, accepting the terms) leaves the kind here, and the screen that arrives reads it once.
 */
export type ArrivalKind = "warp" | "terms";
export type Arrival = { kind: ArrivalKind; at: number };
/** The mark as read by the arriving screen, with how long ago the previous screen left it. */
export type ReadArrival = Arrival & { elapsed: number };

const KEY = "gorole:arrival";
/** A left-over mark older than this is not about the navigation happening now. */
const VALID_MS = 4000;

export function markArrival(kind: ArrivalKind) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ kind, at: Date.now() } satisfies Arrival));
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
