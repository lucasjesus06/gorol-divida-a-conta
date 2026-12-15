import type { Metadata } from "next";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/common/ListSkeleton";
import { PageHeader } from "@/components/layout/PageHeader";
import { CountUp } from "@/components/motion/CountUp";
import { formatCents } from "@/domain/money";
import { getRelations, relationNet, relationTotals, removedTotals } from "@/server/balances";
import { getRenderProfile } from "@/server/auth";
import { RelationList } from "./relation-list";

export const metadata: Metadata = {
  title: "Resumo · GoRolê",
};

async function Summary() {
  const profile = await getRenderProfile();
  const relations = await getRelations(profile.personId);
  const totals = relationTotals(relations);
  const outside = removedTotals(relations);

  return (
    <>
      <PageHeader title="Resumo" description="O que você deve e o que tem a receber, pessoa a pessoa, em todos os rolês." />
      <div className="flex flex-col gap-8">
        <section className="grid grid-cols-2 gap-3">
          <div className="card-surface flex flex-col gap-1 p-4">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Você deve</span>
            <span className="text-2xl font-extrabold text-destructive">
              <CountUp cents={totals.owe} />
            </span>
          </div>
          <div className="card-surface flex flex-col gap-1 p-4">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">A receber</span>
            <span className="text-2xl font-extrabold text-primary-glow">
              <CountUp cents={totals.receive} />
            </span>
          </div>
        </section>

        {(outside.receive > 0 || outside.owe > 0) && (
          <p className="text-xs leading-[1.5] text-muted-foreground">
            Fora dos totais acima:{" "}
            {[outside.receive > 0 ? `${formatCents(outside.receive)} que pessoas removidas devem a você` : null, outside.owe > 0 ? `${formatCents(outside.owe)} que você deve a pessoas removidas` : null].filter(Boolean).join(" e ")}. Quem apagou os dados do app não pode pagar nem receber por aqui; a lista abaixo mostra essas linhas marcadas.
          </p>
        )}

        {relations.length === 0 ? (
          <p className="rounded-[26px] border border-dashed border-primary-glow/40 bg-primary/8 p-5 text-sm text-muted-foreground">Nenhuma dívida em aberto. Quando houver despesas, elas aparecem aqui.</p>
        ) : (
          <RelationList rows={relations.map((relation) => ({ otherId: relation.otherId, name: relation.name, net: relationNet(relation), insideOuting: !relation.isAccount, removed: relation.removed }))} />
        )}
      </div>
    </>
  );
}

export default function SummaryPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Summary />
    </Suspense>
  );
}
