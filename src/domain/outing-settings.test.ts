import { describe, expect, it } from "vitest";
import { effectiveOutingSettings } from "./outing-settings";
import { resolveParameters } from "./system-parameters";

describe("effectiveOutingSettings", () => {
  it("sem nada alterado no sistema valem os padrões", () => {
    expect(effectiveOutingSettings(resolveParameters({}))).toEqual({ voteDays: 3, disputeWindowDays: 7, defaultSplit: "equal", suggestedRoute: "smart" });
  });

  it("segue o que o super admin alterou nos parâmetros", () => {
    const changed = resolveParameters({ "closing.vote_days": 5, "dispute.window_days": 14, "outing.default_split": 1, "outing.suggested_route": 1 });
    expect(effectiveOutingSettings(changed)).toEqual({ voteDays: 5, disputeWindowDays: 14, defaultSplit: "exact", suggestedRoute: "manual" });
  });
});
