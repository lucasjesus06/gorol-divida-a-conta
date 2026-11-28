/**
 * Vibrates the phone with a pattern. Where vibration does not exist (iPhone, installed app on iOS) it does
 * nothing, and it only vibrates after the person has touched the page, as browsers require.
 */
export function haptic(pattern: number | readonly number[]) {
  try {
    if (typeof navigator === "undefined" || !navigator.userActivation?.hasBeenActive || typeof navigator.vibrate !== "function") {
      return;
    }
    navigator.vibrate(typeof pattern === "number" ? pattern : [...pattern]);
  } catch {
    return;
  }
}
