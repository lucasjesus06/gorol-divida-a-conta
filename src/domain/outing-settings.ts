import type { ParameterValues } from "./system-parameters";

/** The order is the stored number of the "outing.default_split" parameter. */
export const splitDefaults = ["equal", "exact"] as const;
export type SplitDefault = (typeof splitDefaults)[number];

/** The order is the stored number of the "outing.suggested_route" parameter. */
export const routeDefaults = ["smart", "manual"] as const;
export type RouteDefault = (typeof routeDefaults)[number];

/** The rules that guide every outing. */
export type EffectiveOutingSettings = {
  voteDays: number;
  disputeWindowDays: number;
  defaultSplit: SplitDefault;
  suggestedRoute: RouteDefault;
};

/**
 * Every outing follows the system parameters the super admin sets. The choices an owner once made for one
 * outing (the old "Ajustes" tab) are kept in the database but no longer read.
 */
export function effectiveOutingSettings(system: ParameterValues): EffectiveOutingSettings {
  return {
    voteDays: system["closing.vote_days"] as number,
    disputeWindowDays: system["dispute.window_days"] as number,
    defaultSplit: splitDefaults[system["outing.default_split"] as number] ?? "equal",
    suggestedRoute: routeDefaults[system["outing.suggested_route"] as number] ?? "smart",
  };
}
