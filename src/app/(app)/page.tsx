import Link from "next/link";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/common/ListSkeleton";
import { OutingCard } from "@/components/common/OutingCard";
import { StatCard } from "@/components/common/StatCard";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { getGuestAccessRequest, isApprovedPerson, isSuperAdmin, listAccessRequests } from "@/server/access";
import { getIdentity, getRenderProfile } from "@/server/auth";
import { getOutingCardStats, getRelations, relationTotals } from "@/server/balances";
import { countPendingJoinRequests } from "@/server/join";
import { listOutings } from "@/server/outings";
import { listMyAwaitingPayments } from "@/server/payments";
import { getProfileCompletion } from "@/server/profiles";
import { getPendingReleaseNote } from "@/server/release-notes";
import { listMyInvites } from "@/server/invites";
import { formatCents } from "@/domain/money";
import { CompleteProfileCard } from "./complete-profile-card";
import { ReleaseNoteDialog } from "./release-note-dialog";
import { InviteCard } from "./invite-card";
import { outingBadge, outingMeta } from "./roles/outing-labels";
import { InstallApp } from "./install-app";

const RECENT_OUTINGS = 3;

async function Dashboard() {
  const profile = await getRenderProfile();
  const identity = await getIdentity();
  const [outings, canCreate, pendingJoins, admin, relations, awaiting, completion, stats, releaseNote, invites] = await Promise.all([
    listOutings(profile.personId),
    isApprovedPerson(profile.personId),
    countPendingJoinRequests(profile.personId),
    identity ? isSuperAdmin(identity.userId) : false,
    getRelations(profile.personId),
    listMyAwaitingPayments(profile.personId),
    getProfileCompletion(profile.personId),
    getOutingCardStats(profile.personId),
    getPendingReleaseNote(profile.personId),
    listMyInvites(profile.personId),
  ]);
  const totals = relationTotals(relations);
  const guestRequest = identity?.kind === "guest" ? await getGuestAccessRequest(identity.userId) : null;
  const pendingAccess = admin ? (await listAccessRequests()).filter((request) => request.status === "pending").length : 0;
  const active = outings.filter((outing) => outing.status === "active");

  return (
    <div className="flex flex-col gap-8">
      {identity?.kind === "account" && releaseNote && <ReleaseNoteDialog note={releaseNote} />}
      <PageHeader
        title={`Olá, ${profile.displayName.split(" ")[0]}`}
        description="Um resumo do que está acontecendo nos seus rolês."
        actions={
          <div className="flex gap-2">
            {canCreate && (
              <Button asChild size="sm">
                <Link href="/roles/novo">Novo rolê</Link>
              </Button>
            )}
          </div>
        }
      />

      {identity?.kind === "guest" && (
        <div className="card-surface flex flex-col gap-3 p-4">
          {guestRequest?.status === "pending" ? (
            <p className="text-sm">Seu pedido de cadastro foi enviado e está aguardando aprovação.</p>
          ) : (
            <>
              <p className="text-sm">
                Você entrou como convidado. Crie o seu cadastro para manter o histórico dos seus rolês e das suas dívidas e ter a
                experiência completa. Sem cadastro, as dívidas precisam ser acertadas dentro do rolê.
              </p>
              <Button asChild>
                <Link href="/pedir-acesso">Criar cadastro</Link>
              </Button>
            </>
          )}
        </div>
      )}

      {invites.length > 0 && (
        <section className="flex flex-col gap-3" aria-label="Convites para rolês">
          <h2 className="text-lg font-bold">{invites.length === 1 ? "Você foi chamado para um rolê" : `Você foi chamado para ${invites.length} rolês`}</h2>
          <ul className="flex flex-col gap-2">
            {invites.map((invite) => (
              <InviteCard key={invite.outingId} outingId={invite.outingId} outingName={invite.outingName} inviterName={invite.inviterName} />
            ))}
          </ul>
        </section>
      )}

      {awaiting.length > 0 && (
        <section className="card-surface flex flex-col gap-3 p-5" aria-label="Pagamentos esperando comprovante">
          <h2 className="text-lg font-bold">{awaiting.length === 1 ? "Você tem 1 pagamento esperando comprovante" : `Você tem ${awaiting.length} pagamentos esperando comprovante`}</h2>
          <ul className="flex flex-col gap-2">
            {awaiting.map((payment) => (
              <li key={payment.id}>
                <Link href={`/roles/${payment.outingId}?visao=divisao`} className="flex items-center justify-between gap-3 rounded-2xl border border-border p-3 text-sm transition-colors hover:bg-accent/40">
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-semibold">
                      {formatCents(payment.amountCents)} para {payment.toName}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">{payment.outingName}</span>
                  </span>
                  <span className="shrink-0 font-semibold text-primary-glow">Enviar comprovante</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* The photo completes the registration; the nickname is optional (empty is the first name) and only suggested. */}
      {identity?.kind === "account" && !completion.hasPhoto && (
        <CompleteProfileCard missing={[...(!completion.hasPhoto ? (["foto"] as const) : []), ...(!completion.hasNickname ? (["apelido"] as const) : [])]} />
      )}

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatCard label="Você deve" value={totals.owe} money href="/resumo" highlight={totals.owe > 0} />
        <StatCard label="A receber" value={totals.receive} money href="/resumo" />
        <StatCard label="Rolês ativos" value={active.length} href="/roles" />
        <StatCard label="Pedidos para aprovar" value={pendingJoins} href="/roles" highlight={pendingJoins > 0} />
        {admin && <StatCard label="Pedidos de acesso" value={pendingAccess} href="/configuracoes/administracao" highlight={pendingAccess > 0} />}
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold">Rolês recentes em aberto</h2>
          {active.length > RECENT_OUTINGS && (
            <Link href="/roles" className="text-sm font-semibold text-primary-glow hover:underline">
              Ver todos
            </Link>
          )}
        </div>
        {active.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {canCreate ? "Você não tem rolês em andamento. Crie um." : "Você não participa de nenhum rolê em andamento."}
          </p>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {active.slice(0, RECENT_OUTINGS).map((outing) => (
              <li key={outing.id}>
                <OutingCard id={outing.id} name={outing.name} icon={outing.icon} meta={outingMeta(outing, stats.get(outing.id))} badge={outingBadge(stats.get(outing.id))} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="flex flex-col gap-8">
      <Suspense fallback={<ListSkeleton />}>
        <Dashboard />
      </Suspense>
      <InstallApp />
    </div>
  );
}
