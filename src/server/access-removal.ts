import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import { asService, getDb } from "@/db/client";
import { accessRemovals, outingParticipants, outings, people } from "@/db/schema";
import { assertCanRemove, assertCanRestore, type RemovalTarget } from "@/domain/access-removal";
import { DomainError } from "@/domain/domain-error";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSuperAdmin } from "./access";
import { anonymizePerson, deletionInput, finishDeletion } from "./account";

/** A ban this long never ends on its own; lifting it is a choice made by restoring the access. */
const BAN_FOREVER = "876000h";

async function assertSuperAdmin(adminId: string) {
  const [admin] = await asService(() => getDb().select({ userId: people.userId }).from(people).where(eq(people.id, adminId)));
  if (!admin?.userId || !(await isSuperAdmin(admin.userId))) {
    throw new DomainError("not_super_admin", "Só o super administrador faz isso.");
  }
}

async function loadTarget(adminId: string, personId: string): Promise<RemovalTarget & { userId: string | null; name: string }> {
  const [person] = await asService(() =>
    getDb()
      .select({ userId: people.userId, name: people.displayName, revokedAt: people.accessRevokedAt, anonymizedAt: people.anonymizedAt })
      .from(people)
      .where(eq(people.id, personId)),
  );
  if (!person) {
    throw new DomainError("person_not_found", "Pessoa não encontrada.");
  }
  const owned = await asService(() =>
    getDb()
      .select({ name: outings.name })
      .from(outings)
      .innerJoin(outingParticipants, eq(outingParticipants.outingId, outings.id))
      .where(and(eq(outingParticipants.personId, personId), eq(outingParticipants.role, "admin"), isNull(outingParticipants.leftAt), eq(outings.status, "active"))),
  );
  return {
    userId: person.userId,
    name: person.name,
    isSelf: adminId === personId,
    isSuperAdmin: person.userId ? await isSuperAdmin(person.userId) : false,
    alreadyRevoked: person.revokedAt !== null,
    anonymized: person.anonymizedAt !== null,
    ownedActiveOutings: owned.map((row) => row.name),
  };
}

export type RemovalPreview = { name: string; ownedActiveOutings: string[]; /** What stays open with other people, to read before deciding. */ openItems: string[] };

/** What the admin should know before removing someone: what stays open and whether erasing is possible. */
export async function previewRemoval(adminId: string, personId: string): Promise<RemovalPreview> {
  await assertSuperAdmin(adminId);
  const target = await loadTarget(adminId, personId);
  const input = await deletionInput(personId);
  const openItems = [
    ...input.openRelations.filter((relation) => relation.netCents !== 0).map((relation) => `acerto em aberto com ${relation.name}`),
    ...(input.pendingPayments > 0 ? [`${input.pendingPayments} pagamento(s) esperando confirmação`] : []),
    ...(input.openBills > 0 ? [`${input.openBills} conta(s) por consumo aberta(s)`] : []),
  ];
  return { name: target.name, ownedActiveOutings: target.ownedActiveOutings, openItems };
}

async function record(personId: string, adminId: string, action: "keep" | "erase" | "restore") {
  await asService(() => getDb().insert(accessRemovals).values({ personId, doneBy: adminId, action }));
}

async function setBan(userId: string | null, banned: boolean) {
  if (!userId) return;
  const { error } = await createSupabaseAdminClient().auth.admin.updateUserById(userId, { ban_duration: banned ? BAN_FOREVER : "none" });
  if (error) {
    throw new DomainError("login_not_changed", "O acesso foi alterado no app, mas não foi possível alterar o login agora. Tente de novo em instantes.");
  }
}

/**
 * Takes the access away. With "keep" the data stays as it was and the access can come back; with "erase" the
 * personal data is erased as well, the way an account is deleted by its owner, and that cannot be undone.
 */
export async function removeAccess(adminId: string, personId: string, input: { mode: "keep" | "erase"; confirmation: string }): Promise<void> {
  await assertSuperAdmin(adminId);
  const target = await loadTarget(adminId, personId);
  assertCanRemove(target, input.mode, input.confirmation);

  if (input.mode === "erase") {
    await anonymizePerson(personId);
    await record(personId, adminId, "erase");
    await finishDeletion(personId);
    return;
  }
  // Repeating it for someone already removed only tries the login again, which is what is left to do if the first time stopped half way.
  if (!target.alreadyRevoked) {
    await asService(() => getDb().update(people).set({ accessRevokedAt: sql`now()`, accessRevokedBy: adminId }).where(eq(people.id, personId)));
    await record(personId, adminId, "keep");
  }
  await setBan(target.userId, true);
}

/** Gives the access back to someone whose data was kept. */
export async function restoreAccess(adminId: string, personId: string): Promise<void> {
  await assertSuperAdmin(adminId);
  const target = await loadTarget(adminId, personId);
  assertCanRestore(target);
  await setBan(target.userId, false);
  await asService(() => getDb().update(people).set({ accessRevokedAt: null, accessRevokedBy: null }).where(eq(people.id, personId)));
  await record(personId, adminId, "restore");
}
