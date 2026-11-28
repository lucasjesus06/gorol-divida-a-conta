import Link from "next/link";
import { OutingCard } from "@/components/common/OutingCard";
import { Button } from "@/components/ui/button";
import { isApprovedPerson } from "@/server/access";
import { getRenderProfile } from "@/server/auth";
import { getOutingCardStats } from "@/server/balances";
import { listOutings } from "@/server/outings";
import { NewOutingSheet } from "./new-outing-sheet";
import { outingBadge, outingMeta } from "./outing-labels";

/** The list of outings in progress, with the "Novo rolê" sheet (already open when it comes from /roles/novo). */
export async function OutingsScreen({ startOpen = false }: { startOpen?: boolean }) {
  const profile = await getRenderProfile();
  const [all, canCreate, stats] = await Promise.all([listOutings(profile.personId), isApprovedPerson(profile.personId), getOutingCardStats(profile.personId)]);
  const outings = all.filter((outing) => outing.status === "active");

  return (
    <div className="motion-stagger flex flex-col gap-2.5">
      <h1 className="text-3xl font-extrabold tracking-tight">Rolês</h1>
      <p className="mt-0.5 text-[13px] font-bold uppercase tracking-[.06em] text-muted-foreground">Em andamento</p>
      {outings.length === 0 ? (
        <p className="rounded-[26px] border border-dashed border-primary-glow/40 bg-primary/8 p-5 text-center text-sm text-muted-foreground">
          {canCreate ? "Você ainda não tem rolês. Crie o primeiro para começar a dividir." : "Você ainda não participa de nenhum rolê."}
        </p>
      ) : (
        outings.map((outing) => (
          <OutingCard key={outing.id} id={outing.id} name={outing.name} icon={outing.icon} meta={outingMeta(outing, stats.get(outing.id))} badge={outingBadge(stats.get(outing.id))} />
        ))
      )}
      {canCreate && <NewOutingSheet startOpen={startOpen} closeHref={startOpen ? "/roles" : undefined} />}
      <Button asChild variant="secondary" size="lg" className="w-full">
        <Link href="/compartilhar?destino=nota">Enviar nota</Link>
      </Button>
      {!canCreate && startOpen && <p className="text-sm">Só quem tem conta aprovada cria rolês.</p>}
    </div>
  );
}
