import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { asService, getDb } from "@/db/client";
import { outingParticipants, outings, ownershipTransfers, people } from "@/db/schema";
import { DomainError } from "@/domain/domain-error";
import { ownershipAnswered, ownershipChanged, ownershipOffered } from "@/domain/notification";
import { assertCanAccept, assertCanOffer } from "@/domain/ownership-transfer";
import { outingContext } from "./expenses";
import { notify } from "./push";

export type OwnershipState = {
  /** People the owner may offer the outing to: with an account, confirmed and still in it. Empty for anyone else. */
  candidates: string[];
  pending: { id: string; fromId: string; toId: string; fromName: string; toName: string } | null;
};

async function pendingOffer(outingId: string) {
  const [row] = await asService(() => getDb().select().from(ownershipTransfers).where(and(eq(ownershipTransfers.outingId, outingId), eq(ownershipTransfers.status, "pending"))));
  return row ?? null;
}

async function accountIds(personIds: string[]): Promise<Set<string>> {
  if (personIds.length === 0) return new Set();
  const rows = await asService(() => getDb().select({ id: people.id, approvedAt: people.accountApprovedAt, anonymizedAt: people.anonymizedAt }).from(people).where(inArray(people.id, personIds)));
  return new Set(rows.filter((row) => row.approvedAt !== null && row.anonymizedAt === null).map((row) => row.id));
}

/** What the outing screen needs: the open offer, if any, and who the owner may choose. */
export async function getOwnershipState(personId: string, outingId: string): Promise<OwnershipState> {
  const context = await outingContext(personId, outingId);
  const offer = await pendingOffer(outingId);
  const isOwner = context.outing.role === "admin";
  const others = context.participants.filter((participant) => participant.personId !== personId).map((participant) => participant.personId);
  const withAccount = isOwner && context.outing.status === "active" && !offer ? await accountIds(others) : new Set<string>();
  return {
    candidates: [...withAccount],
    pending:
      offer && (offer.fromId === personId || offer.toId === personId)
        ? { id: offer.id, fromId: offer.fromId, toId: offer.toId, fromName: context.names.get(offer.fromId) ?? "Pessoa", toName: context.names.get(offer.toId) ?? "Pessoa" }
        : null,
  };
}

export async function offerOwnership(ownerId: string, outingId: string, toId: string): Promise<void> {
  const context = await outingContext(ownerId, outingId);
  assertCanOffer({
    isOwner: context.outing.role === "admin",
    outingActive: context.outing.status === "active",
    isSelf: ownerId === toId,
    targetInOuting: context.participantIds.has(toId),
    targetHasAccount: (await accountIds([toId])).has(toId),
    hasPendingOffer: (await pendingOffer(outingId)) !== null,
  });
  try {
    await asService(() => getDb().insert(ownershipTransfers).values({ outingId, fromId: ownerId, toId }));
  } catch {
    throw new DomainError("offer_already_pending", "Já existe uma oferta esperando resposta. Cancele-a para fazer outra.");
  }
  await notify(toId, ownershipOffered({ fromName: context.names.get(ownerId) ?? "O dono", outingId, outingName: context.outing.name }));
}

async function loadOffer(personId: string, outingId: string, transferId: string, side: "from" | "to") {
  const offer = await pendingOffer(outingId);
  if (!offer || offer.id !== transferId || (side === "from" ? offer.fromId : offer.toId) !== personId) {
    throw new DomainError("offer_not_found", "Esta oferta não existe mais.");
  }
  return offer;
}

export async function cancelOwnershipOffer(ownerId: string, outingId: string, transferId: string): Promise<void> {
  await outingContext(ownerId, outingId);
  await loadOffer(ownerId, outingId, transferId, "from");
  await asService(() => getDb().update(ownershipTransfers).set({ status: "cancelled", decidedAt: new Date() }).where(and(eq(ownershipTransfers.id, transferId), eq(ownershipTransfers.status, "pending"))));
}

/** The chosen person accepts or refuses. Accepting swaps the two roles in one step, so the outing never has two owners or none. */
export async function answerOwnership(personId: string, outingId: string, transferId: string, accept: boolean): Promise<void> {
  const context = await outingContext(personId, outingId);
  const offer = await loadOffer(personId, outingId, transferId, "to");

  if (accept) {
    const [owner] = await asService(() =>
      getDb().select({ role: outingParticipants.role, leftAt: outingParticipants.leftAt }).from(outingParticipants).where(and(eq(outingParticipants.outingId, outingId), eq(outingParticipants.personId, offer.fromId))),
    );
    assertCanAccept({
      ownerStillOwner: owner?.role === "admin" && owner.leftAt === null,
      targetStillInOuting: context.participantIds.has(personId),
      outingActive: context.outing.status === "active",
    });
    await asService(() =>
      getDb().transaction(async (tx) => {
        const decided = await tx
          .update(ownershipTransfers)
          .set({ status: "accepted", decidedAt: new Date() })
          .where(and(eq(ownershipTransfers.id, offer.id), eq(ownershipTransfers.status, "pending")))
          .returning({ id: ownershipTransfers.id });
        if (decided.length === 0) {
          throw new DomainError("offer_not_found", "Esta oferta não existe mais.");
        }
        await tx.update(outingParticipants).set({ role: "member" }).where(and(eq(outingParticipants.outingId, outingId), eq(outingParticipants.personId, offer.fromId)));
        await tx.update(outingParticipants).set({ role: "admin" }).where(and(eq(outingParticipants.outingId, outingId), eq(outingParticipants.personId, personId)));
      }),
    );
  } else {
    await asService(() => getDb().update(ownershipTransfers).set({ status: "declined", decidedAt: new Date() }).where(and(eq(ownershipTransfers.id, offer.id), eq(ownershipTransfers.status, "pending"))));
  }

  const toName = context.names.get(personId) ?? "A pessoa";
  await notify(offer.fromId, ownershipAnswered({ toName, accepted: accept, outingId, outingName: context.outing.name }));
  if (accept) {
    const [outing] = await asService(() => getDb().select({ name: outings.name }).from(outings).where(eq(outings.id, outingId)));
    await Promise.all(
      context.participants
        .filter((participant) => participant.personId !== personId && participant.personId !== offer.fromId)
        .map((participant) => notify(participant.personId, ownershipChanged({ newOwnerName: toName, outingId, outingName: outing?.name ?? context.outing.name }))),
    );
  }
}
