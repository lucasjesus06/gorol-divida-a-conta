import { describe, expect, it } from "vitest";
import { assertExpenseDateAllowed } from "./expense-date";

const now = new Date("2026-12-15T15:00:00Z");
const at = (iso: string) => new Date(iso);
const code = expect.objectContaining({ code: "expense_date_in_future" });

describe("assertExpenseDateAllowed", () => {
  it("aceita hoje, ontem, o passado e amanhã", () => {
    expect(() => assertExpenseDateAllowed(at("2026-12-15T12:00:00-03:00"), now)).not.toThrow();
    expect(() => assertExpenseDateAllowed(at("2026-01-02T12:00:00-03:00"), now)).not.toThrow();
    expect(() => assertExpenseDateAllowed(at("2026-12-16T12:00:00-03:00"), now)).not.toThrow();
    expect(() => assertExpenseDateAllowed(at("2026-12-16T23:59:00-03:00"), now)).not.toThrow();
  });

  it("recusa de depois de amanhã em diante, como o ano errado", () => {
    expect(() => assertExpenseDateAllowed(at("2026-12-17T00:30:00-03:00"), now)).toThrowError(code);
    expect(() => assertExpenseDateAllowed(at("2027-12-15T12:00:00-03:00"), now)).toThrowError(code);
  });

  it("usa o dia do Brasil, não o do relógio universal", () => {
    // 01:00 UTC de 16/12 ainda é 22:00 de 15/12 em São Paulo: hoje é 15, e o limite é 16.
    const lateNight = at("2026-12-16T01:00:00Z");
    expect(() => assertExpenseDateAllowed(at("2026-12-17T02:00:00Z"), lateNight)).not.toThrow();
    expect(() => assertExpenseDateAllowed(at("2026-12-18T04:00:00Z"), lateNight)).toThrowError(code);
  });
});
