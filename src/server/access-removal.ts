import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import { asService, getDb } from "@/db/client";
import { accessRemovals, outingParticipants, outings, people } from "@/db/schema";
import { assertCanBan, assertCanDrop, assertCanErase, type RemovalTarget } from "@/domain/access-removal";
import { DomainError } from "@/domain/domain-error";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSuperAdmin } from "./access";
import { anonymizePerson, deletionInput, finishDeletion, outingSuccessor } from "./account";
import { addBans, liftBans } from "./bans";

/** A ban this long never ends on its own; lifting it is a choice made by lifting the ban. */
const BAN_FOREVER = "876000h";

async function assertSuperAdmin(adminId: string) {
  const [admin] = await asService(() => getDb().select({ userId: people.userId }).from(people).where(eq(people.id, adminId)));
  if (!admin?.userId || !(await isSuperAdmin(admin.userId))) {
    throw new DomainError("not_super_admin", "Só o super administrador faz isso.");
  }
}

/** For each open outing the person owns: who takes it over, or that nobody can. */
async function handovers(personId: string, owned: { id: string; name: string }[]) {
  const found = await Promise.all(owned.map(async (outing) => ({ name: outing.name, successor: await asService(() => outingSuccessor(getDb(), outing.id, personId)) })));
  return {
    outingsWithoutSuccessor: found.filter((entry) => entry.successor === null).map((entry) => entry.name),
    handovers: found.flatMap((entry) => (entry.successor ? [`${entry.name} passa para ${entry.successor.name}`] : [])),
  };
}

async function loadTarget(adminId: string, personId: string): Promise<RemovalTarget & { handovers: string[]; userId: string | null; name: string; phone: string }> {
  const [person] = await asService(() =>
    getDb()
      .select({ userId: people.userId, name: people.displayName, phone: people.phone, revokedAt: people.accessRevokedAt, anonymizedAt: people.anonymizedAt })
      .from(people)
      .where(eq(people.id, personId)),
  );
  if (!person) {
    throw new DomainError("person_not_found", "Pessoa não encontrada.");
  }
  const owned = await asService(() =>
    getDb()
      .select({ id: outings.id, name: outings.name })
      .from(outings)
      .innerJoin(outingParticipants, eq(outingParticipants.outingId, outings.id))
      .where(and(eq(outingParticipants.personId, personId), eq(outingParticipants.role, "admin"), isNull(outingParticipants.leftAt), eq(outings.status, "active"))),
  );
  return {
    userId: person.userId,
    name: person.name,
    phone: person.phone,
    isSelf: adminId === personId,
    isSuperAdmin: person.userId ? await isSuperAdmin(person.userId) : false,
    banned: person.revokedAt !== null,
    anonymized: person.anonymizedAt !== null,
    ...(await handovers(personId, owned)),
  };
}

export type RemovalPreview = { name: string; /** Open outings nobody can take over: they block cleaning the data. */ outingsWithoutSuccessor: string[]; /** Open outings that pass to another member when the data is cleaned. */ handovers: string[]; /** What stays open with other people, to read before deciding. */ openItems: string[] };

/** What the admin should know before banning or cleaning someone: what stays open and whether cleaning is possible. */
export async function previewRemoval(adminId: string, personId: string): Promise<RemovalPreview> {
  await assertSuperAdmin(adminId);
  const target = await loadTarget(adminId, personId);
  const input = await deletionInput(personId);
  const openItems = [
    ...input.openRelations.filter((relation) => relation.netCents !== 0).map((relation) => `acerto em aberto com ${relation.name}`),
    ...(input.pendingPayments > 0 ? [`${input.pendingPayments} pagamento(s) esperando confirmação`] : []),
    ...(input.openBills > 0 ? [`${input.openBills} conta(s) por consumo aberta(s)`] : []),
  ];
  return { name: target.name, outingsWithoutSuccessor: target.outingsWithoutSuccessor, handovers: target.handovers, openItems };
}

async function record(personId: string, adminId: string, action: "drop" | "ban" | "unban" | "erase") {
  await asService(() => getDb().insert(accessRemovals).values({ personId, doneBy: adminId, action }));
}

/** Ends every session of the login, so that nobody can renew one: the person has to log in again. */
async function endSessions(userId: string | null) {
  if (!userId) return;
  try {
    await asService(() => getDb().execute(sql`delete from auth.sessions where user_id = ${userId}`));
  } catch {
    throw new DomainError("sessions_not_ended", "O app já pediu o novo login, mas não foi possível encerrar as sessões no serviço de login agora. Tente de novo em instantes.");
  }
}

async function setLoginBan(userId: string | null, banned: boolean) {
  if (!userId) return;
  const { error } = await createSupabaseAdminClient().auth.admin.updateUserById(userId, { ban_duration: banned ? BAN_FOREVER : "none" });
  if (error) {
    throw new DomainError("login_not_changed", "O acesso foi alterado no app, mas não foi possível alterar o login agora. Tente de novo em instantes.");
  }
}

/**
 * Derrubar acesso: the person has to log in again. Every session started before now stops working, and
 * the ones the login service holds are ended. Nothing else changes: the person can log in right away.
 */
export async function dropAccess(adminId: string, personId: string): Promise<void> {
  await assertSuperAdmin(adminId);
  const target = await loadTarget(adminId, personId);
  assertCanDrop(target);
  await asService(() => getDb().update(people).set({ sessionsValidAfter: sql`now()` }).where(eq(people.id, personId)));
  await record(personId, adminId, "drop");
  await endSessions(target.userId);
}

/**
 * Banimento: no access and no new registration. The e-mail and the phone are banned, the login is blocked and
 * its sessions end. The data stays, and the ban can be lifted. Repeating it only tries the login again.
 */
export async function banAccess(adminId: string, personId: string, confirmation: string): Promise<void> {
  await assertSuperAdmin(adminId);
  const target = await loadTarget(adminId, personId);
  assertCanBan(target, confirmation);

  if (!target.banned) {
    const email = target.userId ? (await createSupabaseAdminClient().auth.admin.getUserById(target.userId)).data.user?.email ?? undefined : undefined;
    await addBans(personId, adminId, { email, phone: target.phone });
    await asService(() => getDb().update(people).set({ accessRevokedAt: sql`now()`, accessRevokedBy: adminId, sessionsValidAfter: sql`now()` }).where(eq(people.id, personId)));
    await record(personId, adminId, "ban");
  }
  await setLoginBan(target.userId, true);
  await endSessions(target.userId);
}

/** Lifts the ban: the contacts are free again and the person can use the app if the data is still there. */
export async function liftBan(adminId: string, personId: string): Promise<void> {
  await assertSuperAdmin(adminId);
  const target = await loadTarget(adminId, personId);
  const lifted = await liftBans(personId, adminId);
  if (lifted === 0 && !target.banned) {
    throw new DomainError("not_banned", "Esta pessoa não está banida.");
  }
  if (!target.anonymized) {
    await setLoginBan(target.userId, false);
    await asService(() => getDb().update(people).set({ accessRevokedAt: null, accessRevokedBy: null }).where(eq(people.id, personId)));
  }
  await record(personId, adminId, "unban");
}

/**
 * Limpar dados: the personal data is erased, the way an account is deleted by its owner, and the login is
 * deleted, so the person has to ask for access again. A ban, if there is one, stays. It cannot be undone.
 */
export async function eraseData(adminId: string, personId: string, confirmation: string): Promise<void> {
  await assertSuperAdmin(adminId);
  const target = await loadTarget(adminId, personId);
  assertCanErase(target, confirmation);
  await anonymizePerson(personId);
  await record(personId, adminId, "erase");
  await finishDeletion(personId);
}
