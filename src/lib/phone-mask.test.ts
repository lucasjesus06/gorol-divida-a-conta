import { describe, expect, it } from "vitest";
import { maskPhone, phoneDigits } from "./phone-mask";

describe("maskPhone", () => {
  it.each([
    ["", ""],
    ["1", "(1"],
    ["119", "(11) 9"],
    ["11987", "(11) 987"],
    ["1187654321", "(11) 8765-4321"],
    ["11987654321", "(11) 98765-4321"],
    ["+55 (11) 98765-4321", "(11) 98765-4321"],
    ["119876543210", "(11) 98765-4321"],
  ])("%j vira %j", (input, output) => {
    expect(maskPhone(input)).toBe(output);
  });

  it("conta os dígitos", () => {
    expect(phoneDigits("(11) 98765-4321")).toBe(11);
  });
});
