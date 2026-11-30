import "server-only";
import { and, eq, isNull, ne, sql } from "drizzle-orm";
import { asService, getDb } from "@/db/client";
import { outingParticipants, outings, people } from "@/db/schema";
import { DomainError } from "@/domain/domain-error";
import { accountOutingName } from "@/domain/invite";
import { inviteAnswered } from "@/domain/notification";
import { assertAdmin } from "@/domain/outing-access";
import { findOuting } from "./outings";
import { notifyOutingOwners } from "./push";

type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

export type MyInvite = { outingId: string; outingName: string; inviterName: string };

const CANCELLED = () => new DomainError("invite_cancelled", "Este convite foi cancelado por quem organiza o rolê.");

/** Invites waiting for this person's answer, to show on the start screen. */
export async function listMyInvites(personId: string): Promise<MyInvite[]> {
  return asService(async () => {
    const rows = await getDb()
      .select({ outingId: outingParticipants.outingId, outingName: outings.name })
      .from(outingParticipants)
      .innerJoin(outings, eq(outings.id, outingParticipants.outingId))
      .where(and(eq(outingParticipants.personId, personId), eq(outingParticipants.inviteStatus, "pending"), isNull(outingParticipants.confirmedAt), eq(outings.status, "active")));
    return Promise.all(
      rows.map(async (row) => {
        const [owner] = await getDb()
          .select({ name: outingParticipants.displayName })
          .from(outingParticipants)
          .where(and(eq(outingParticipants.outingId, row.outingId), eq(outingParticipants.role, "admin")));
        return { ...row, inviterName: owner?.name ?? "Alguém" };
      }),
    );
  });
}

/**
 * Puts an invited account holder in the outing, under their own name (the nickname or the account name; the owner's
 * typing is only kept when that name is already taken in the outing). Used by the in-app answer and by the link.
 */
export async function admitAccountHolder(tx: Tx, outingId: string, personId: string): Promise<{ name: string }> {
  const [row] = await tx
    .select({ id: outingParticipants.id, typed: outingParticipants.displayName, confirmedAt: outingParticipants.confirmedAt, leftAt: outingParticipants.leftAt })
    .from(outingParticipants)
    .where(and(eq(outingParticipants.outingId, outingId), eq(outingParticipants.personId, personId)))
    .for("update");
  if (!row || row.leftAt !== null) throw CANCELLED();
  if (row.confirmedAt !== null) return { name: row.typed };
  const [account] = await tx.select({ displayName: people.displayName, nickname: people.nickname }).from(people).where(eq(people.id, personId));
  const wanted = account ? accountOutingName(account) : row.typed;
  const [taken] = await tx
    .select({ id: outingParticipants.id })
    .from(outingParticipants)
    .where(and(eq(outingParticipants.outingId, outingId), ne(outingParticipants.id, row.id), sql`lower(${outingParticipants.displayName}) = lower(${wanted})`));
  const name = taken ? row.typed : wanted;
  await tx.update(outingParticipants).set({ confirmedAt: sql`now()`, inviteStatus: "accepted", displayName: name }).where(eq(outingParticipants.id, row.id));
  return { name };
}

async function outingName(outingId: string) {
  const [outing] = await getDb().select({ name: outings.name, status: outings.status }).from(outings).where(eq(outings.id, outingId));
  if (!outing || outing.status !== "active") throw CANCELLED();
  return outing.name;
}

/** The person accepts in the app: they are in, with their own name, and their name leaves the link's list. */
export async function acceptInvite(personId: string, outingId: string): Promise<void> {
  const result = await asService(async () => {
    const name = await outingName(outingId);
    const admitted = await getDb().transaction((tx) => admitAccountHolder(tx, outingId, personId));
    return { outing: name, name: admitted.name };
  });
  await notifyOutingOwners(outingId, inviteAnswered({ name: result.name, accepted: true, outingId, outingName: result.outing }));
}

/** The person declines: they stay out, and the owner sees "recusou" on the list (and may remove the place). */
export async function declineInvite(personId: string, outingId: string): Promise<void> {
  const result = await asService(async () => {
    const name = await outingName(outingId);
    const declined = await getDb()
      .update(outingParticipants)
      .set({ inviteStatus: "declined" })
      .where(and(eq(outingParticipants.outingId, outingId), eq(outingParticipants.personId, personId), isNull(outingParticipants.confirmedAt), eq(outingParticipants.inviteStatus, "pending")))
      .returning({ name: outingParticipants.displayName });
    if (declined.length === 0) throw CANCELLED();
    return { outing: name, name: declined[0]!.name };
  });
  await notifyOutingOwners(outingId, inviteAnswered({ name: result.name, accepted: false, outingId, outingName: result.outing }));
}

/**
 * The owner takes out someone who has not come in yet (invite waiting or declined, or a guest who never used the link).
 * The place is removed: an answer to the invite afterwards says it was cancelled. Nothing was owed, since only people
 * who are in take part in expenses.
 */
export async function cancelInvite(ownerId: string, outingId: string, participantId: string): Promise<void> {
  const outing = await findOuting(ownerId, outingId);
  assertAdmin({ role: outing.role, status: "active" });
  const removed = await asService(() =>
    getDb()
      .delete(outingParticipants)
      .where(and(eq(outingParticipants.id, participantId), eq(outingParticipants.outingId, outingId), isNull(outingParticipants.confirmedAt), eq(outingParticipants.role, "member")))
      .returning({ personId: outingParticipants.personId }),
  );
  if (removed.length === 0) {
    throw new DomainError("participant_already_in", "Esta pessoa já entrou no rolê: use Remover.");
  }
}
