import { describe, expect, it } from "vitest";
import { effectiveOutingSettings, suggestedServiceCharge } from "./outing-settings";
import { resolveParameters } from "./system-parameters";

describe("effectiveOutingSettings", () => {
  it("sem nada alterado no sistema valem os padrões", () => {
    expect(effectiveOutingSettings(resolveParameters({}))).toEqual({ voteDays: 3, disputeWindowDays: 7, defaultSplit: "equal", suggestedRoute: "smart", serviceFeePercent: 0 });
  });

  it("segue o que o super admin alterou nos parâmetros", () => {
    const changed = resolveParameters({ "closing.vote_days": 5, "dispute.window_days": 14, "outing.default_split": 1, "outing.suggested_route": 1, "outing.service_fee_percent": 13 });
    expect(effectiveOutingSettings(changed)).toEqual({ voteDays: 5, disputeWindowDays: 14, defaultSplit: "exact", suggestedRoute: "manual", serviceFeePercent: 13 });
  });
});

describe("suggestedServiceCharge", () => {
  it("é a porcentagem sobre os itens, arredondada ao centavo", () => {
    expect(suggestedServiceCharge([5000, 3000], 10)).toBe(800);
    expect(suggestedServiceCharge([3333], 13)).toBe(433);
    expect(suggestedServiceCharge([], 10)).toBe(0);
    expect(suggestedServiceCharge([5000], 0)).toBe(0);
  });
});
