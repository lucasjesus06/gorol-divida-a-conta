import { describe, expect, it } from "vitest";
import { formatCents } from "@/domain/money";
import { sceneMoney } from "./scene-format";

describe("sceneMoney", () => {
  it("mostra reais e centavos, sem arredondar para o real", () => {
    expect(sceneMoney(4550)).toBe(formatCents(4550));
    expect(sceneMoney(4550)).toContain("45,50");
    expect(sceneMoney(4550)).not.toContain("46");
  });

  it("valores intermediários da contagem arredondam só para o centavo", () => {
    expect(sceneMoney(4549.6)).toBe(formatCents(4550));
    expect(sceneMoney(0)).toContain("0,00");
  });
});
