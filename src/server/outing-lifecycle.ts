import "server-only";
import { and, count, eq, inArray, isNotNull, isNull, ne, or } from "drizzle-orm";
import { asService, getDb } from "@/db/client";
import { accessRequests, amnestyItems, billClaims, billItems, closingVotes, consumptionBills, debtTransfers, expenses, files, outingParticipants, outingReopenings, outings, ownershipTransfers, payerRequests, payments, people } from "@/db/schema";
import { DomainError } from "@/domain/domain-error";
import { reviseExpense as reviseExpenseDomain } from "@/domain/expense";
import { assertCanLeaveAsNotParticipant, notRecognizedBlocker, sharesWithout, type NotRecognizedInput } from "@/domain/not-recognized";
import { outingClosed, participantLeft, participantNotRecognized, participantRemoved } from "@/domain/notification";
import { assertCanClose, assertCanLeave, closeBlockers, leaveBlockers, openAfterLeaving, type Blocker, type LeaveInput } from "@/domain/outing-closing";
import { assertAdmin } from "@/domain/outing-access";
import { assertCanDeleteOuting, assertDeleteConfirmed, outingDeletionBlock, type DeletionCheck } from "@/domain/outing-deletion";
import type { OutingIcon } from "@/domain/outing";
import { computeOutingBalances } from "@/domain/outing-balance";
import { pairStatement } from "@/domain/pair-statement";
import { netsFromTransfers, splitPayable, summarizeRoutes } from "@/domain/settlement-routes";
import { loadLedgerForOutings, removedIds } from "./balances";
import { assertActiveOuting, hasAccount, insertVersion, loadCurrent, outingContext } from "./expenses";
import { notify } from "./push";

export async function closeInput(outingId: string, names: Map<string, string>) {
  const ledger = await loadLedgerForOutings([outingId]);
  const balances = computeOutingBalances(outingId, ledger.expenses, ledger.payments, ledger.amnesties, ledger.funds, ledger.transfers);

  const [participants, pendingPayments, bills, requests, undivided] = await Promise.all([
    asService(() =>
      getDb()
        .select({ personId: outingParticipants.personId, userId: people.userId, accountApprovedAt: people.accountApprovedAt })
        .from(outingParticipants)
        .innerJoin(people, eq(people.id, outingParticipants.personId))
        .where(and(eq(outingParticipants.outingId, outingId), isNull(outingParticipants.leftAt))),
    ),
    getDb().select({ id: payments.id }).from(payments).where(and(eq(payments.outingId, outingId), eq(payments.status, "declared"))),
    getDb().select({ id: consumptionBills.id }).from(consumptionBills).where(and(eq(consumptionBills.outingId, outingId), inArray(consumptionBills.status, ["open", "closing"]))),
    asService(() => getDb().select({ guestUserId: accessRequests.guestUserId }).from(accessRequests).where(eq(accessRequests.status, "pending"))),
    getDb().select({ id: expenses.id }).from(expenses).where(and(eq(expenses.outingId, outingId), eq(expenses.status, "active"), eq(expenses.splitMethod, "pending"))),
  ]);
  const pendingGuests = new Set(requests.map((request) => request.guestUserId));
  const awaiting = participants.filter((participant) => participant.accountApprovedAt === null && participant.userId !== null && pendingGuests.has(participant.userId));

  // What is open with a "Pessoa removida" cannot be settled through the app, so it does not hold the outing open.
  const removed = await removedIds([...balances.keys()]);
  const nets =
    removed.size === 0
      ? new Map([...balances.values()].map((balance) => [balance.participantId, balance.netCents]))
      : netsFromTransfers(
          splitPayable(summarizeRoutes(outingId, balances.values(), ledger.expenses, ledger.payments, ledger.amnesties, ledger.funds, new Date(), ledger.transfers).smartTransfers, removed).payable,
        );
  const open = [...balances.keys()].filter((personId) => !removed.has(personId)).map((personId) => ({ personId, netCents: nets.get(personId) ?? 0 }));

  return {
    people: open,
    balances: open.map((entry) => ({ name: names.get(entry.personId) ?? "Pessoa", netCents: entry.netCents })),
    pendingPayments: pendingPayments.length,
    guestsAwaitingAccount: awaiting.map((participant) => names.get(participant.personId) ?? "Pessoa"),
    openBills: bills.length,
    undividedExpenses: undivided.length,
  };
}

/** What still stops the owner from closing the outing; empty when it can be closed. */
export async function getCloseBlockers(personId: string, outingId: string): Promise<Blocker[]> {
  const context = await outingContext(personId, outingId);
  assertAdmin({ role: context.outing.role, status: "active" });
  if (context.outing.status !== "active") {
    return [];
  }
  return closeBlockers(await closeInput(outingId, context.names));
}

/** Marks the outing as closed and tells the others. The caller has already checked that closing is allowed. */
export async function finalizeClose(personId: string, outingId: string, context: Awaited<ReturnType<typeof outingContext>>): Promise<void> {
  const closed = await asService(() =>
    getDb()
      .update(outings)
      .set({ status: "closed", closedAt: new Date(), closedBy: personId })
      .where(and(eq(outings.id, outingId), eq(outings.status, "active")))
      .returning({ id: outings.id }),
  );
  if (closed.length === 0) {
    throw new DomainError("outing_closed", "Este rolê já foi encerrado.");
  }
  await Promise.all(
    context.participants.filter((participant) => participant.personId !== personId).map((participant) => notify(participant.personId, outingClosed({ outingId, outingName: context.outing.name }))),
  );
}

/** The owner closes an outing that has nothing left to settle. Debts between people are not erased. */
export async function closeOuting(personId: string, outingId: string): Promise<void> {
  const context = await outingContext(personId, outingId);
  assertAdmin({ role: context.outing.role, status: "active" });
  assertActiveOuting(context.outing.status);
  assertCanClose(await closeInput(outingId, context.names));
  await finalizeClose(personId, outingId, context);
}

async function leaveInput(outingId: string, targetId: string, context: Awaited<ReturnType<typeof outingContext>>): Promise<LeaveInput> {
  const ledger = await loadLedgerForOutings([outingId]);
  const others = context.participants.filter((participant) => participant.personId !== targetId);
  const openWith = others.map((other) => ({
    name: other.name,
    netCents: pairStatement(targetId, other.personId, ledger.expenses, ledger.payments, ledger.amnesties, ledger.funds, ledger.transfers).netByOutingCents.get(outingId) ?? 0,
  }));

  const [pending, claims] = await Promise.all([
    getDb()
      .select({ id: payments.id })
      .from(payments)
      .where(and(eq(payments.outingId, outingId), eq(payments.status, "declared"), or(eq(payments.fromId, targetId), eq(payments.toId, targetId), eq(payments.onBehalfOfId, targetId)))),
    getDb()
      .select({ itemId: billClaims.itemId })
      .from(billClaims)
      .innerJoin(billItems, eq(billItems.id, billClaims.itemId))
      .innerJoin(consumptionBills, eq(consumptionBills.id, billItems.billId))
      .where(and(eq(consumptionBills.outingId, outingId), inArray(consumptionBills.status, ["open", "closing"]), eq(billClaims.personId, targetId))),
  ]);
  return {
    isOwner: context.participants.some((participant) => participant.personId === targetId && participant.role === "admin"),
    hasAccount: await hasAccount(targetId),
    openWith,
    pendingPayments: pending.length,
    hasOpenBillClaims: claims.length > 0,
  };
}

async function leave(actorId: string, outingId: string, targetId: string, self: boolean) {
  const context = await outingContext(actorId, outingId);
  assertActiveOuting(context.outing.status);
  const target = context.participants.find((participant) => participant.personId === targetId);
  if (!target) {
    throw new DomainError("participant_not_found", "Esta pessoa não está mais no rolê.");
  }
  assertCanLeave(await leaveInput(outingId, targetId, context), self);

  const updated = await asService(() =>
    getDb()
      .update(outingParticipants)
      .set({ leftAt: new Date(), leftBy: actorId })
      .where(and(eq(outingParticipants.outingId, outingId), eq(outingParticipants.personId, targetId), isNull(outingParticipants.leftAt)))
      .returning({ id: outingParticipants.id }),
  );
  if (updated.length === 0) {
    throw new DomainError("participant_not_found", "Esta pessoa não está mais no rolê.");
  }
  if (self) {
    const owner = context.participants.find((participant) => participant.role === "admin");
    if (owner) {
      await notify(owner.personId, participantLeft({ personName: target.name, outingId, outingName: context.outing.name }));
    }
  } else {
    await notify(targetId, participantRemoved({ outingName: context.outing.name }));
  }
}

/** A member leaves on their own, only when nothing is open with anyone. */
export async function leaveOuting(personId: string, outingId: string): Promise<void> {
  await leave(personId, outingId, personId, true);
}

/** Only the owner removes someone, and only when the removal harms nobody: nothing open with any other person. */
export async function removeParticipant(ownerId: string, outingId: string, targetId: string): Promise<void> {
  const context = await outingContext(ownerId, outingId);
  assertAdmin({ role: context.outing.role, status: "active" });
  if (targetId === ownerId) {
    throw new DomainError("owner_cannot_leave", "O dono não sai do rolê: encerre o rolê quando tudo estiver acertado.");
  }
  await leave(ownerId, outingId, targetId, false);
}

export type LeavePreview = {
  blockers: Blocker[];
  /** What stays open after leaving, from the person's point of view (negative: they owe). */
  openWith: { name: string; netCents: number }[];
};

/** Before "Sair do rolê": what would stop the exit and what goes on between the people afterwards. */
export async function getLeavePreview(personId: string, outingId: string): Promise<LeavePreview> {
  const context = await outingContext(personId, outingId);
  const input = await leaveInput(outingId, personId, context);
  return { blockers: leaveBlockers(input), openWith: openAfterLeaving(input) };
}

/** Why this person cannot leave now, to show before they try. */
export async function getLeaveBlockers(actorId: string, outingId: string, targetId: string) {
  const context = await outingContext(actorId, outingId);
  if (actorId !== targetId) {
    assertAdmin({ role: context.outing.role, status: "active" });
  }
  return leaveBlockers(await leaveInput(outingId, targetId, context));
}

type Context = Awaited<ReturnType<typeof outingContext>>;

async function notRecognizedInput(outingId: string, personId: string, context: Context): Promise<{ input: NotRecognizedInput; shareCents: number }> {
  const [ledger, leave, transfers] = await Promise.all([
    loadLedgerForOutings([outingId]),
    leaveInput(outingId, personId, context),
    asService(() =>
      getDb()
        .select({ id: debtTransfers.id })
        .from(debtTransfers)
        .where(and(eq(debtTransfers.outingId, outingId), inArray(debtTransfers.status, ["pending", "accepted"]), or(eq(debtTransfers.fromId, personId), eq(debtTransfers.toId, personId)))),
    ),
  ]);
  const active = ledger.expenses.filter((expense) => expense.status === "active" && expense.outingId === outingId);
  return {
    input: {
      isOwner: leave.isOwner,
      paidAnExpense: active.some((expense) => expense.payers.some((payer) => payer.participantId === personId && payer.amountCents > 0)),
      hasPayments: ledger.payments.some((payment) => payment.status !== "rejected" && [payment.fromId, payment.toId, payment.onBehalfOfId].includes(personId)),
      hasTransfers: transfers.length > 0,
      hasAmnesties: ledger.amnesties.some((amnesty) => (amnesty.creditorId === personId || amnesty.debtorId === personId) && amnesty.items.some((item) => item.outingId === outingId)),
      hasOpenBillClaims: leave.hasOpenBillClaims,
    },
    shareCents: active.reduce((sum, expense) => sum + (expense.shares.get(personId) ?? 0), 0),
  };
}

/** Before "Não reconheço este rolê": whether the person may use it and how much of theirs the others would take on. */
export async function getNotRecognizedPreview(personId: string, outingId: string): Promise<{ blocker: string | null; shareCents: number }> {
  const context = await outingContext(personId, outingId);
  const { input, shareCents } = await notRecognizedInput(outingId, personId, context);
  return { blocker: notRecognizedBlocker(input), shareCents };
}

/**
 * "Não reconheço este rolê / fui adicionado por engano": the person leaves and every expense they were in gets a new
 * version without them, their part going to the others (see sharesWithout). Everyone who stays is told.
 */
export async function leaveAsNotParticipant(personId: string, outingId: string): Promise<void> {
  const context = await outingContext(personId, outingId);
  assertActiveOuting(context.outing.status);
  await redistributeAndLeave(personId, outingId, personId, context);
  const notice = participantNotRecognized({ personName: context.names.get(personId) ?? "Alguém", outingId, outingName: context.outing.name });
  await Promise.all(context.participants.filter((participant) => participant.personId !== personId).map((participant) => notify(participant.personId, notice)));
}

/** The owner takes out someone added by mistake: the same as that person saying they did not take part. */
export async function removeAsNotParticipant(ownerId: string, outingId: string, targetId: string): Promise<void> {
  const context = await outingContext(ownerId, outingId);
  assertAdmin({ role: context.outing.role, status: "active" });
  assertActiveOuting(context.outing.status);
  if (!context.participantIds.has(targetId)) {
    throw new DomainError("participant_not_found", "Esta pessoa não está mais no rolê.");
  }
  await redistributeAndLeave(ownerId, outingId, targetId, context);
  await notify(targetId, participantRemoved({ outingName: context.outing.name }));
  const notice = participantNotRecognized({ personName: context.names.get(targetId) ?? "Alguém", outingId, outingName: context.outing.name });
  await Promise.all(context.participants.filter((participant) => participant.personId !== targetId && participant.personId !== ownerId).map((participant) => notify(participant.personId, notice)));
}

async function redistributeAndLeave(actorId: string, outingId: string, targetId: string, context: Context): Promise<void> {
  const { input } = await notRecognizedInput(outingId, targetId, context);
  assertCanLeaveAsNotParticipant(input);

  const ledger = await loadLedgerForOutings([outingId]);
  const involved = ledger.expenses.filter((expense) => expense.status === "active" && expense.outingId === outingId && (expense.shares.get(targetId) ?? 0) > 0);
  const revisions = await Promise.all(
    involved.map(async (expense) => {
      const current = await loadCurrent(outingId, expense.id, context.names);
      const { revision } = reviseExpenseDomain(current, {
        id: crypto.randomUUID(),
        description: current.description,
        totalCents: current.totalCents,
        payers: current.payers,
        split: { method: "exact", shares: sharesWithout(current, targetId) },
        // The new version keeps who registered it: the person who left never registered expenses here.
        registeredBy: current.registeredBy,
        occurredAt: current.occurredAt,
        createdAt: new Date(),
      });
      return { current, revision };
    }),
  );

  await asService(() =>
    getDb().transaction(async (tx) => {
      for (const { current, revision } of revisions) {
        await insertVersion(tx, outingId, current.registeredBy, revision, undefined);
        await tx.update(expenses).set({ status: "superseded" }).where(and(eq(expenses.id, current.id), eq(expenses.status, "active")));
      }
      const left = await tx
        .update(outingParticipants)
        .set({ leftAt: new Date(), leftBy: actorId })
        .where(and(eq(outingParticipants.outingId, outingId), eq(outingParticipants.personId, targetId), isNull(outingParticipants.leftAt)))
        .returning({ id: outingParticipants.id });
      if (left.length === 0) {
        throw new DomainError("participant_not_found", "Esta pessoa não está mais no rolê.");
      }
    }),
  );
}

/** For the owner, before removing someone: whether "adicionado por engano" applies and what the others would take on. */
export async function getRemovalPreview(ownerId: string, outingId: string, targetId: string): Promise<{ mistake: { blocker: string | null; shareCents: number }; keepingAccounts: LeavePreview }> {
  const context = await outingContext(ownerId, outingId);
  assertAdmin({ role: context.outing.role, status: "active" });
  const [{ input, shareCents }, leave] = await Promise.all([notRecognizedInput(outingId, targetId, context), leaveInput(outingId, targetId, context)]);
  return { mistake: { blocker: notRecognizedBlocker(input), shareCents }, keepingAccounts: { blockers: leaveBlockers(leave), openWith: openAfterLeaving(leave) } };
}

export type LeftOutingView = {
  id: string;
  name: string;
  icon: OutingIcon;
  status: "active" | "closed";
  /** What is still open with each person, from the viewer's point of view: negative, the viewer owes. */
  debts: { personId: string; name: string; netCents: number }[];
  /** Payments made to the viewer that wait for their answer. */
  toConfirm: { id: string; fromName: string; amountCents: number }[];
};

/**
 * An outing the person left, seen read-only: leaving does not take away what is open, so they still see whom they owe
 * (and who owes them), pay and confirm what they receive. Null when the person never took part or is still in it.
 */
export async function getLeftOutingView(personId: string, outingId: string): Promise<LeftOutingView | null> {
  return asService(async () => {
    const [membership] = await getDb()
      .select({ leftAt: outingParticipants.leftAt })
      .from(outingParticipants)
      .where(and(eq(outingParticipants.outingId, outingId), eq(outingParticipants.personId, personId), isNotNull(outingParticipants.confirmedAt)));
    if (!membership?.leftAt) return null;
    const [outing] = await getDb()
      .select({ id: outings.id, name: outings.name, status: outings.status, emoji: outings.iconEmoji, color: outings.iconColor, shine: outings.iconShine })
      .from(outings)
      .where(eq(outings.id, outingId));
    if (!outing) return null;
    const [ledger, received] = await Promise.all([
      loadLedgerForOutings([outingId]),
      getDb()
        .select({ id: payments.id, fromId: payments.fromId, amountCents: payments.amountCents })
        .from(payments)
        .where(and(eq(payments.outingId, outingId), eq(payments.toId, personId), eq(payments.status, "declared"))),
    ]);
    const name = (id: string) => ledger.personNames.get(id) ?? "Pessoa";
    const debts = [...ledger.personNames.keys()]
      .filter((otherId) => otherId !== personId)
      .map((otherId) => ({
        personId: otherId,
        name: name(otherId),
        netCents: pairStatement(personId, otherId, ledger.expenses, ledger.payments, ledger.amnesties, ledger.funds, ledger.transfers).projectedNetByOutingCents.get(outingId) ?? 0,
      }))
      .filter((debt) => debt.netCents !== 0);
    return {
      id: outing.id,
      name: outing.name,
      icon: { emoji: outing.emoji, color: outing.color, shine: outing.shine },
      status: outing.status,
      debts,
      toConfirm: received.map((row) => ({ id: row.id, fromName: name(row.fromId), amountCents: row.amountCents })),
    };
  });
}


/**
 * What the outing still holds. Read as the server, after the owner check: some of these rows (forgiven debts, files)
 * are visible only to the people involved, and the owner not seeing them must not make the outing look empty.
 */
function deletionCheck(personId: string, outingId: string): Promise<DeletionCheck> {
  return asService(async () => {
    const total = async (rows: Promise<{ n: number }[]>) => Number((await rows)[0]?.n ?? 0);
    const [expenseCount, paymentCount, others, members] = await Promise.all([
      total(getDb().select({ n: count() }).from(expenses).where(eq(expenses.outingId, outingId))),
      total(getDb().select({ n: count() }).from(payments).where(eq(payments.outingId, outingId))),
      Promise.all([
        total(getDb().select({ n: count() }).from(consumptionBills).where(eq(consumptionBills.outingId, outingId))),
        total(getDb().select({ n: count() }).from(payerRequests).where(eq(payerRequests.outingId, outingId))),
        total(getDb().select({ n: count() }).from(closingVotes).where(eq(closingVotes.outingId, outingId))),
        total(getDb().select({ n: count() }).from(outingReopenings).where(eq(outingReopenings.outingId, outingId))),
        total(getDb().select({ n: count() }).from(debtTransfers).where(eq(debtTransfers.outingId, outingId))),
        total(getDb().select({ n: count() }).from(amnestyItems).where(eq(amnestyItems.outingId, outingId))),
        total(getDb().select({ n: count() }).from(files).where(eq(files.outingId, outingId))),
      ]),
      total(
        getDb()
          .select({ n: count() })
          .from(outingParticipants)
          .where(and(eq(outingParticipants.outingId, outingId), ne(outingParticipants.personId, personId), isNotNull(outingParticipants.confirmedAt), isNull(outingParticipants.leftAt))),
      ),
    ]);
    return { expenses: expenseCount, payments: paymentCount, otherRecords: others.reduce((sum, n) => sum + n, 0), otherMembers: members };
  });
}

/** Why the owner cannot delete the outing, or null when it can be deleted. Only the owner is told anything. */
export async function getDeleteBlock(personId: string, outingId: string): Promise<string | null> {
  const context = await outingContext(personId, outingId);
  assertAdmin({ role: context.outing.role, status: "active" });
  return outingDeletionBlock(await deletionCheck(personId, outingId));
}

/**
 * Deletes an outing that has no expense, no payment and nobody else in it, after the owner typed the confirmation.
 * Anything else stays: history is not erased. If something arrived between the check and the delete, the database
 * refuses (its links to the outing do not cascade) and the owner gets the same explanation.
 */
export async function deleteOuting(personId: string, outingId: string, confirmation: string): Promise<void> {
  assertDeleteConfirmed(confirmation);
  const context = await outingContext(personId, outingId);
  assertAdmin({ role: context.outing.role, status: "active" });
  assertCanDeleteOuting(await deletionCheck(personId, outingId));
  try {
    await asService(() =>
      getDb().transaction(async (tx) => {
        // An unanswered offer of the outing only points at it; it carries nothing to keep.
        await tx.delete(ownershipTransfers).where(eq(ownershipTransfers.outingId, outingId));
        await tx.delete(outings).where(eq(outings.id, outingId));
      }),
    );
  } catch (error) {
    const text = `${(error as Error)?.message ?? ""} ${(error as { cause?: Error })?.cause?.message ?? ""}`;
    if (text.includes("violates foreign key constraint")) {
      throw new DomainError("outing_cannot_be_deleted", outingDeletionBlock({ expenses: 0, payments: 0, otherRecords: 1, otherMembers: 0 }) ?? "Este rolê não pode ser excluído.");
    }
    throw error;
  }
}
