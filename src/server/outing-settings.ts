import "server-only";
import { effectiveOutingSettings, type EffectiveOutingSettings } from "@/domain/outing-settings";
import { getParameterValues } from "./system-parameters";

/** The rules in force for every outing, from the system parameters. */
export async function getEffectiveSettings(): Promise<EffectiveOutingSettings> {
  return effectiveOutingSettings(await getParameterValues());
}
