import { afterEach, describe, expect, it, vi } from "vitest";
import { haptic } from "./haptics";

function withNavigator(value: unknown) {
  vi.stubGlobal("navigator", value);
}

describe("haptic", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("vibrates after the person has touched the page", () => {
    const vibrate = vi.fn();
    withNavigator({ userActivation: { hasBeenActive: true }, vibrate });
    haptic([10, 30, 40]);
    expect(vibrate).toHaveBeenCalledWith([10, 30, 40]);
  });

  it("does nothing before any touch", () => {
    const vibrate = vi.fn();
    withNavigator({ userActivation: { hasBeenActive: false }, vibrate });
    haptic(8);
    expect(vibrate).not.toHaveBeenCalled();
  });

  it("does nothing where vibration does not exist", () => {
    withNavigator({ userActivation: { hasBeenActive: true } });
    expect(() => haptic(8)).not.toThrow();
  });

  it("does nothing when the browser refuses", () => {
    withNavigator({
      userActivation: { hasBeenActive: true },
      vibrate: () => {
        throw new Error("blocked");
      },
    });
    expect(() => haptic(8)).not.toThrow();
  });
});
