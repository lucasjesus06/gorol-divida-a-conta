import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { inviteState } from "@/domain/access";
import { listAccessRequests, listAccounts, listInvites } from "@/server/access";
import { requireSuperAdmin } from "@/server/auth";
import { listBannedPeople } from "@/server/bans";
import { DismissInviteButton, DropAccessButton, InviteCreator, LiftBanButton, RemovalAction, RequestCard, RevokeInviteButton } from "./admin-panel";

export const metadata: Metadata = {
  title: "Administração · GoRolê",
};

const inviteLabels = { usable: "Aguardando uso", used: "Usado", revoked: "Revogado", expired: "Vencido" } as const;
const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

async function AdminContent() {
  const me = await requireSuperAdmin();
  const [requests, invites, accounts, banned] = await Promise.all([listAccessRequests(), listInvites(), listAccounts(), listBannedPeople()]);
  const pending = requests.filter((request) => request.status === "pending");
  const now = new Date();

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Pedidos de acesso</h2>
        {pending.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum pedido esperando.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {pending.map((request) => (
              <RequestCard
                key={request.id}
                request={{
                  id: request.id,
                  name: request.name,
                  email: request.email,
                  phone: request.phone,
                }}
              />
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Convites</h2>
        <InviteCreator />
        <ul className="flex flex-col gap-2">
          {invites.map((invite) => (
            <li key={invite.id} className="card-surface flex items-center justify-between p-3 text-sm">
              <span>{dateFormat.format(invite.createdAt)}</span>
              <span className="flex items-center gap-3">
                <span className="text-muted-foreground">{inviteLabels[inviteState(invite, now)]}</span>
                {inviteState(invite, now) === "usable" ? <RevokeInviteButton inviteId={invite.id} /> : <DismissInviteButton inviteId={invite.id} />}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Contas aprovadas</h2>
        <ul className="flex flex-col gap-2">
          {accounts.map((account) => (
            <li key={account.id} className="card-surface flex flex-col gap-3 p-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-medium">{account.displayName}</span>
                  <span className="text-muted-foreground">{account.phone}</span>
                </span>
                {account.accessRevokedAt && <span className="shrink-0 rounded-full bg-destructive/15 px-3 py-1 text-xs font-semibold text-destructive">Banido</span>}
                {account.isSuperAdmin && <span className="shrink-0 rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold text-primary-glow">Super admin</span>}
              </div>
              {!account.isSuperAdmin && account.id !== me.personId && (
                <div className="flex flex-wrap items-start justify-end gap-2">
                  {account.accessRevokedAt ? <LiftBanButton personId={account.id} /> : <DropAccessButton personId={account.id} />}
                  {!account.accessRevokedAt && <RemovalAction kind="ban" personId={account.id} name={account.displayName} />}
                  <RemovalAction kind="erase" personId={account.id} name={account.displayName} />
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      {banned.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">Banidos</h2>
          <ul className="flex flex-col gap-2">
            {banned.map((entry) => (
              <li key={entry.personId} className="card-surface flex items-center justify-between gap-3 p-3 text-sm">
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-medium">{entry.name}</span>
                  <span className="truncate text-muted-foreground">{entry.contacts.join(" · ")}</span>
                  <span className="text-muted-foreground">desde {dateFormat.format(entry.since)}</span>
                </span>
                <LiftBanButton personId={entry.personId} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export default function AdminPage() {
  return (
    <>
      <PageHeader
        title="Administração"
        description="Pedidos de acesso, convites e contas. Só o super administrador derruba o acesso, bane ou limpa os dados de alguém."
        backHref="/configuracoes"
      />
      <Suspense fallback={null}>
        <AdminContent />
      </Suspense>
    </>
  );
}
