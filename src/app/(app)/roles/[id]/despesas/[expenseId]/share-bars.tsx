"use client";

import { GrowInView, RankBars } from "@/components/dashboard/charts";
import { formatCents } from "@/domain/money";

/** Each one's part of the expense as ranked bars, growing when they show. */
export function ShareBars({ shares }: { shares: { personId: string; name: string; amountCents: number }[] }) {
  return (
    <GrowInView>
      <RankBars format={formatCents} rows={[...shares].sort((a, b) => b.amountCents - a.amountCents).map((share) => ({ key: share.personId, name: share.name, value: share.amountCents }))} />
    </GrowInView>
  );
}
