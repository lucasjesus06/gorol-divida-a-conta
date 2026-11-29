import type { Cents } from "./money";
import type { ParameterValues } from "./system-parameters";

/** The order is the stored number of the "outing.default_split" parameter. */
export const splitDefaults = ["equal", "exact"] as const;
export type SplitDefault = (typeof splitDefaults)[number];

/** The order is the stored number of the "outing.suggested_route" parameter. */
export const routeDefaults = ["smart", "manual"] as const;
export type RouteDefault = (typeof routeDefaults)[number];

export const serviceFeeOptions = [0, 10, 13] as const;
export type ServiceFeePercent = (typeof serviceFeeOptions)[number];

/** The rules that guide every outing. */
export type EffectiveOutingSettings = {
  voteDays: number;
  disputeWindowDays: number;
  defaultSplit: SplitDefault;
  suggestedRoute: RouteDefault;
  serviceFeePercent: ServiceFeePercent;
};

/**
 * Every outing follows the system parameters the super admin sets. The choices an owner once made for one
 * outing (the old "Ajustes" tab) are kept in the database but no longer read.
 */
export function effectiveOutingSettings(system: ParameterValues): EffectiveOutingSettings {
  const fee = system["outing.service_fee_percent"];
  return {
    voteDays: system["closing.vote_days"] as number,
    disputeWindowDays: system["dispute.window_days"] as number,
    defaultSplit: splitDefaults[system["outing.default_split"] as number] ?? "equal",
    suggestedRoute: routeDefaults[system["outing.suggested_route"] as number] ?? "smart",
    serviceFeePercent: serviceFeeOptions.find((option) => option === fee) ?? 0,
  };
}

/** The suggested service charge for the items typed so far, rounded to the cent. */
export function suggestedServiceCharge(itemCents: Cents[], percent: number): Cents {
  const total = itemCents.reduce((sum, cents) => sum + cents, 0);
  return Math.round((total * percent) / 100);
}
