import type { OutingBadge } from "@/components/common/OutingCard";
import { formatCents } from "@/domain/money";
import type { OutingCardStats } from "@/server/balances";
import type { OutingListItem } from "@/server/outings";

export const kindLabels = { event: "Pontual", recurring: "Recorrente" } as const;

/** "Pontual · 5 pessoas · R$ 450,00": the type and the summary of an outing card. */
export function outingMeta(outing: OutingListItem, stats?: OutingCardStats) {
  const people = `${outing.peopleCount} ${outing.peopleCount === 1 ? "pessoa" : "pessoas"}`;
  return `${kindLabels[outing.kind]} · ${people} · ${formatCents(stats?.totalCents ?? 0)}`;
}

/** Something pending for the person (owes or has to receive) in the attention tone; settled in mint. */
export function outingBadge(stats?: OutingCardStats): OutingBadge | undefined {
  if (!stats) return undefined;
  if (stats.netCents < 0) return { text: "Você deve", tone: "attention" };
  if (stats.netCents > 0) return { text: "A receber", tone: "attention" };
  return { text: stats.totalCents > 0 ? "Em dia" : "Novo", tone: "ok" };
}
