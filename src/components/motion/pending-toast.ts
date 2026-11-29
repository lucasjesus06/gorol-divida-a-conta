/**
 * A toast for an action that leaves the screen (the server redirects): the form marks the text when it sends,
 * the next screen shows it. A refusal keeps the person on the form and clears the mark.
 */
const KEY = "gorole:toast";
/** A mark older than this belongs to an earlier action. */
const VALID_MS = 15000;

export function markPendingToast(text: string) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ text, at: Date.now() }));
  } catch {
    return;
  }
}

export function clearPendingToast() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    return;
  }
}

export function takePendingToast(): string | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    const mark = raw ? (JSON.parse(raw) as { text: string; at: number }) : null;
    return mark && Date.now() - mark.at < VALID_MS ? mark.text : null;
  } catch {
    return null;
  }
}
