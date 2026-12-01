import type { Metadata } from "next";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/common/ListSkeleton";
import { OutingCard } from "@/components/common/OutingCard";
import { PageHeader } from "@/components/layout/PageHeader";
import { getRenderProfile } from "@/server/auth";
import { getOutingCardStats } from "@/server/balances";
import { listOutings } from "@/server/outings";
import { outingMeta } from "../roles/outing-labels";

export const metadata: Metadata = {
  title: "Histórico · GoRolê",
};

const monthFormat = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });

/** Closed outings grouped by the month they closed, the most recent first. */
async function History() {
  const profile = await getRenderProfile();
  const [outings, stats] = await Promise.all([listOutings(profile.personId), getOutingCardStats(profile.personId)]);
  const closed = outings.filter((outing) => outing.status === "closed").sort((a, b) => (b.closedAt?.getTime() ?? 0) - (a.closedAt?.getTime() ?? 0));
  const months = new Map<string, typeof closed>();
  for (const outing of closed) {
    const month = monthFormat.format(outing.closedAt ?? outing.createdAt);
    months.set(month, [...(months.get(month) ?? []), outing]);
  }

  return (
    <>
      <PageHeader title="Histórico" description="Os rolês que já foram encerrados." />
      {closed.length === 0 ? (
        <div className="rounded-[26px] border border-dashed border-primary-glow/40 bg-primary/8 p-6">
          <p className="text-sm text-muted-foreground">Quando um rolê for encerrado, ele aparece aqui, com as despesas e os acertos.</p>
        </div>
      ) : (
        <div className="motion-stagger flex flex-col gap-2.5">
          {[...months].map(([month, list]) => [
            <h2 key={month} className="mt-2 text-[13px] font-bold uppercase tracking-[.06em] text-muted-foreground">
              {month}
            </h2>,
            ...list.map((outing) => <OutingCard key={outing.id} id={outing.id} name={outing.name} icon={outing.icon} meta={outingMeta(outing, stats.get(outing.id), "Rolê encerrado")} muted />),
          ])}
        </div>
      )}
    </>
  );
}

export default function HistoryPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <History />
    </Suspense>
  );
}
