import "server-only";
import { and, asc, desc, eq, inArray, isNotNull, isNull, ne, or, sql } from "drizzle-orm";
import { asService, getDb } from "@/db/client";
import {
  accessRequests,
  amnesties,
  billClaims,
  billItems,
  consumptionBills,
  expensePayers,
  expenseShares,
  expenses,
  files,
  notifications,
  outingParticipants,
  outings,
  ownershipTransfers,
  paymentReceiptReadings,
  payments,
  people,
  pixKeys,
  pushSubscriptions,
  sharedFunds,
  termsAcceptances,
} from "@/db/schema";
import { REMOVED_NAME, assertCanDeleteAccount, deletionBlockers, placeholderPhone, removedNameFor, type DeletionBlocker, type DeletionInput } from "@/domain/account-deletion";
import { DomainError } from "@/domain/domain-error";
import { ownershipReceived } from "@/domain/notification";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSuperAdmin } from "./access";
import { getRelations, relationNet } from "./balances";
import { notify } from "./push";
import { removeStored } from "./storage";

type Reader = Pick<ReturnType<typeof getDb>, "select">;

/** Who takes over an outing when its owner goes: the member with an account who registered the most expenses in it, the oldest one on a tie. */
export async function outingSuccessor(db: Reader, outingId: string, ownerId: string): Promise<{ personId: string; name: string } | null> {
  const [row] = await db
    .select({ personId: outingParticipants.personId, name: outingParticipants.displayName })
    .from(outingParticipants)
    .innerJoin(people, eq(people.id, outingParticipants.personId))
    .where(
      and(
        eq(outingParticipants.outingId, outingId),
        ne(outingParticipants.personId, ownerId),
        isNotNull(outingParticipants.confirmedAt),
        isNull(outingParticipants.leftAt),
        isNotNull(people.accountApprovedAt),
        isNull(people.anonymizedAt),
      ),
    )
    .orderBy(
      desc(sql`(select count(*) from expenses where expenses.outing_id = ${outingParticipants.outingId} and expenses.registered_by = ${outingParticipants.personId} and expenses.status = 'active')`),
      asc(outingParticipants.joinedAt),
    )
    .limit(1);
  return row ?? null;
}

export async function deletionInput(personId: string): Promise<DeletionInput> {
  const [person] = await asService(() => getDb().select({ userId: people.userId }).from(people).where(eq(people.id, personId)));
  const [owned, relations, pending, bills, superAdmin] = await Promise.all([
    asService(() =>
      getDb()
        .select({ name: outings.name })
        .from(outings)
        .innerJoin(outingParticipants, eq(outingParticipants.outingId, outings.id))
        .where(and(eq(outingParticipants.personId, personId), eq(outingParticipants.role, "admin"), isNull(outingParticipants.leftAt), eq(outings.status, "active"))),
    ),
    // The person's own balances, read for the admin: the reader is not the person, so this runs with service access.
    asService(() => getRelations(personId)),
    asService(() =>
      getDb()
        .select({ id: payments.id })
        .from(payments)
        .where(and(eq(payments.status, "declared"), or(eq(payments.fromId, personId), eq(payments.toId, personId), eq(payments.onBehalfOfId, personId)))),
    ),
    asService(() =>
      getDb()
        .selectDistinct({ id: consumptionBills.id })
        .from(consumptionBills)
        .leftJoin(billItems, eq(billItems.billId, consumptionBills.id))
        .leftJoin(billClaims, and(eq(billClaims.itemId, billItems.id), eq(billClaims.personId, personId)))
        .where(and(inArray(consumptionBills.status, ["open", "closing"]), or(eq(consumptionBills.openedBy, personId), sql`${billClaims.personId} is not null`))),
    ),
    person?.userId ? isSuperAdmin(person.userId) : false,
  ]);
  return {
    ownedActiveOutings: owned.map((row) => row.name),
    openRelations: relations.map((relation) => ({ name: relation.name, netCents: relationNet(relation) })),
    pendingPayments: pending.length,
    openBills: bills.length,
    isSuperAdmin: superAdmin,
  };
}

/** Why the account cannot be deleted now, to show before the person tries. */
export async function getDeletionBlockers(personId: string): Promise<DeletionBlocker[]> {
  return deletionBlockers(await deletionInput(personId));
}

/**
 * Deletes the account of the person: what identifies them is erased and the shared history stays, under the
 * name "Pessoa removida". The data goes first, in one step; the photo and the login follow, and can be repeated.
 */
export async function deleteAccount(personId: string, confirmation: string): Promise<void> {
  const [person] = await asService(() => getDb().select({ anonymizedAt: people.anonymizedAt }).from(people).where(eq(people.id, personId)));
  if (!person) {
    throw new DomainError("person_not_found", "Pessoa não encontrada.");
  }
  if (!person.anonymizedAt) {
    assertCanDeleteAccount(await deletionInput(personId), confirmation);
    await anonymizePerson(personId);
  }
  await finishDeletion(personId);
}

/** Erases what identifies the person and keeps the shared history under "Pessoa removida". */
export async function anonymizePerson(personId: string): Promise<void> {
  const handedOver: { outingId: string; outingName: string; successorId: string }[] = [];
  await asService(() =>
    getDb().transaction(async (tx) => {
      const now = new Date();
      const [person] = await tx.select({ userId: people.userId }).from(people).where(eq(people.id, personId)).for("update");

      // A phone number is required and unique: the removed person keeps one that nobody can dial.
      let salt = 0;
      for (;;) {
        const [taken] = await tx.select({ id: people.id }).from(people).where(and(eq(people.phone, placeholderPhone(personId, salt)), sql`${people.id} <> ${personId}`));
        if (!taken) break;
        salt += 1;
      }
      const phone = placeholderPhone(personId, salt);
      await tx.update(people).set({ displayName: REMOVED_NAME, phone, nickname: null, pixKey: null, pixKeyType: null, accountApprovedAt: null, anonymizedAt: now }).where(eq(people.id, personId));

      // An outing needs an owner: the ones the person owned pass to the next member (or are closed if nobody can take over), and the closed ones just lose theirs.
      const owned = await tx
        .select({ id: outingParticipants.id, outingId: outingParticipants.outingId, status: outings.status })
        .from(outingParticipants)
        .innerJoin(outings, eq(outings.id, outingParticipants.outingId))
        .where(and(eq(outingParticipants.personId, personId), eq(outingParticipants.role, "admin")));
      for (const membership of owned) {
        const successor = membership.status === "active" ? await outingSuccessor(tx, membership.outingId, personId) : null;
        if (membership.status === "active" && !successor) {
          // Nobody with an account can run it, and no admin can open someone else's outing: it is closed, and its history stays.
          await tx.update(outings).set({ status: "closed", closedAt: now, closedBy: personId }).where(eq(outings.id, membership.outingId));
        }
        await tx.update(outingParticipants).set({ role: "member" }).where(eq(outingParticipants.id, membership.id));
        if (successor) {
          await tx.update(outingParticipants).set({ role: "admin" }).where(and(eq(outingParticipants.outingId, membership.outingId), eq(outingParticipants.personId, successor.personId)));
          const [outing] = await tx.select({ name: outings.name }).from(outings).where(eq(outings.id, membership.outingId));
          handedOver.push({ outingId: membership.outingId, outingName: outing?.name ?? "o rolê", successorId: successor.personId });
        }
      }

      // In every outing the name becomes "Pessoa removida" (numbered if another removed person is already there), and the person leaves.
      const memberships = await tx.select({ id: outingParticipants.id, outingId: outingParticipants.outingId, leftAt: outingParticipants.leftAt }).from(outingParticipants).where(eq(outingParticipants.personId, personId));
      for (const membership of memberships) {
        const others = await tx
          .select({ name: outingParticipants.displayName })
          .from(outingParticipants)
          .where(and(eq(outingParticipants.outingId, membership.outingId), sql`${outingParticipants.id} <> ${membership.id}`));
        await tx
          .update(outingParticipants)
          .set({ displayName: removedNameFor(others.map((other) => other.name)), leftAt: membership.leftAt ?? now, leftBy: membership.leftAt ? undefined : personId })
          .where(eq(outingParticipants.id, membership.id));
      }

      // The name read from receipts of payments made to this person.
      const received = await tx.select({ id: payments.id }).from(payments).where(eq(payments.toId, personId));
      if (received.length > 0) {
        await tx.update(paymentReceiptReadings).set({ recipientName: null }).where(inArray(paymentReceiptReadings.paymentId, received.map((payment) => payment.id)));
      }

      await tx
        .update(accessRequests)
        .set({ name: REMOVED_NAME, email: sql`'removido-' || ${accessRequests.id} || '@removido.invalid'`, phone: phone })
        .where(person?.userId ? or(eq(accessRequests.personId, personId), eq(accessRequests.guestUserId, person.userId)) : eq(accessRequests.personId, personId));
      await tx.delete(pixKeys).where(eq(pixKeys.personId, personId));
      await tx.delete(notifications).where(eq(notifications.personId, personId));
      await tx.delete(pushSubscriptions).where(eq(pushSubscriptions.personId, personId));

      // A shared-expenses arrangement ends with the account.
      await tx
        .update(sharedFunds)
        .set({ status: "ended", endedAt: now, endedBy: personId })
        .where(and(eq(sharedFunds.status, "active"), or(eq(sharedFunds.personA, personId), eq(sharedFunds.personB, personId))));
      await tx
        .update(sharedFunds)
        .set({ status: "declined" })
        .where(and(eq(sharedFunds.status, "pending"), or(eq(sharedFunds.personA, personId), eq(sharedFunds.personB, personId))));

      // An offer of an outing to or from the person can no longer be answered.
      await tx
        .update(ownershipTransfers)
        .set({ status: "cancelled", decidedAt: now })
        .where(and(eq(ownershipTransfers.status, "pending"), or(eq(ownershipTransfers.fromId, personId), eq(ownershipTransfers.toId, personId))));
    }),
  );
  // After the work is saved: a notice that fails must not undo it.
  await Promise.all(handedOver.map((outing) => notify(outing.successorId, ownershipReceived({ outingId: outing.outingId, outingName: outing.outingName }))));
}

/** The part outside the database: the photo and the login. It can be repeated until it works. */
export async function finishDeletion(personId: string): Promise<void> {
  const [person] = await asService(() => getDb().select({ userId: people.userId, anonymizedAt: people.anonymizedAt }).from(people).where(eq(people.id, personId)));
  if (!person?.anonymizedAt) {
    throw new DomainError("account_not_deleted", "Esta conta ainda não foi excluída.");
  }
  // The photo goes from the storage first, then its row: if this is repeated, what is left is removed.
  const photos = await asService(() => getDb().select({ id: files.id, path: files.path }).from(files).where(and(eq(files.ownerId, personId), eq(files.kind, "profile_photo"))));
  await removeStored(photos.map((photo) => photo.path));
  if (photos.length > 0) {
    await asService(() => getDb().delete(files).where(inArray(files.id, photos.map((photo) => photo.id))));
  }
  if (person.userId) {
    const { error } = await createSupabaseAdminClient().auth.admin.deleteUser(person.userId);
    if (error) {
      throw new DomainError("login_not_deleted", "Seus dados foram apagados, mas não foi possível encerrar o seu acesso agora. Tente de novo em instantes.");
    }
  }
}

export type PersonalDataExport = {
  generatedAt: string;
  person: { id: string; name: string; nickname: string | null; phone: string; createdAt: string };
  pixKeys: { type: string; key: string; inUse: boolean }[];
  outings: { outing: string; role: string; nameInOuting: string; joinedAt: string; leftAt: string | null }[];
  expenses: { outing: string; description: string; totalCents: number; date: string; status: string; paidCents: number; shareCents: number }[];
  payments: { outing: string; direction: "sent" | "received" | "on_behalf"; amountCents: number; status: string; declaredAt: string }[];
  amnesties: { direction: "given" | "received"; amountCents: number; date: string }[];
  sharedExpenses: { status: string; since: string | null; until: string | null }[];
  notifications: { kind: string; title: string; body: string; createdAt: string }[];
  termsAcceptances: { version: string; acceptedAt: string; remindersConsent: boolean; remindersWithdrawnAt: string | null }[];
  files: { kind: string; name: string; sizeBytes: number; createdAt: string }[];
  pushDevices: number;
};

const iso = (date: Date | null) => (date ? date.toISOString() : null);

/** Everything the app keeps about the person, as a file they can keep. File contents are not included, only their names. */
export async function exportPersonalData(personId: string): Promise<PersonalDataExport> {
  return asService(async () => {
    const db = getDb();
    const [person] = await db.select().from(people).where(eq(people.id, personId));
    if (!person) {
      throw new DomainError("person_not_found", "Pessoa não encontrada.");
    }
    const [pixRows, memberships, payerRows, shareRows, paymentRows, amnestyRows, fundRows, noticeRows, termsRows, fileRows, pushRows] = await Promise.all([
      db.select().from(pixKeys).where(eq(pixKeys.personId, personId)),
      db
        .select({ outing: outings.name, role: outingParticipants.role, nameInOuting: outingParticipants.displayName, joinedAt: outingParticipants.joinedAt, leftAt: outingParticipants.leftAt })
        .from(outingParticipants)
        .innerJoin(outings, eq(outings.id, outingParticipants.outingId))
        .where(eq(outingParticipants.personId, personId))
        .orderBy(asc(outingParticipants.joinedAt)),
      db.select({ expenseId: expensePayers.expenseId, amountCents: expensePayers.amountCents }).from(expensePayers).where(eq(expensePayers.personId, personId)),
      db.select({ expenseId: expenseShares.expenseId, amountCents: expenseShares.amountCents }).from(expenseShares).where(eq(expenseShares.personId, personId)),
      db
        .select({ outing: outings.name, fromId: payments.fromId, toId: payments.toId, amountCents: payments.amountCents, status: payments.status, declaredAt: payments.declaredAt })
        .from(payments)
        .innerJoin(outings, eq(outings.id, payments.outingId))
        .where(or(eq(payments.fromId, personId), eq(payments.toId, personId), eq(payments.onBehalfOfId, personId)))
        .orderBy(asc(payments.declaredAt)),
      db
        .select({ creditorId: amnesties.creditorId, amountCents: amnesties.totalCents, createdAt: amnesties.createdAt })
        .from(amnesties)
        .where(or(eq(amnesties.creditorId, personId), eq(amnesties.debtorId, personId)))
        .orderBy(asc(amnesties.createdAt)),
      db.select().from(sharedFunds).where(or(eq(sharedFunds.personA, personId), eq(sharedFunds.personB, personId))),
      db.select().from(notifications).where(eq(notifications.personId, personId)).orderBy(asc(notifications.createdAt)),
      db.select().from(termsAcceptances).where(eq(termsAcceptances.personId, personId)),
      db.select().from(files).where(eq(files.ownerId, personId)),
      db.select({ id: pushSubscriptions.id }).from(pushSubscriptions).where(eq(pushSubscriptions.personId, personId)),
    ]);

    const expenseIds = [...new Set([...payerRows, ...shareRows].map((row) => row.expenseId))];
    const expenseRows =
      expenseIds.length === 0
        ? []
        : await db
            .select({ id: expenses.id, outing: outings.name, description: expenses.description, totalCents: expenses.totalCents, date: expenses.occurredAt, status: expenses.status })
            .from(expenses)
            .innerJoin(outings, eq(outings.id, expenses.outingId))
            .where(inArray(expenses.id, expenseIds))
            .orderBy(asc(expenses.occurredAt));

    const sum = (rows: { expenseId: string; amountCents: number }[], id: string) => rows.filter((row) => row.expenseId === id).reduce((total, row) => total + row.amountCents, 0);
    return {
      generatedAt: new Date().toISOString(),
      person: { id: person.id, name: person.displayName, nickname: person.nickname, phone: person.phone, createdAt: person.createdAt.toISOString() },
      pixKeys: pixRows.map((row) => ({ type: row.type, key: row.value, inUse: row.isDefault })),
      outings: memberships.map((row) => ({ outing: row.outing, role: row.role, nameInOuting: row.nameInOuting, joinedAt: row.joinedAt.toISOString(), leftAt: iso(row.leftAt) })),
      expenses: expenseRows.map((row) => ({ outing: row.outing, description: row.description, totalCents: row.totalCents, date: row.date.toISOString(), status: row.status, paidCents: sum(payerRows, row.id), shareCents: sum(shareRows, row.id) })),
      payments: paymentRows.map((row) => ({ outing: row.outing, direction: row.fromId === personId ? "sent" : row.toId === personId ? "received" : "on_behalf", amountCents: row.amountCents, status: row.status, declaredAt: row.declaredAt.toISOString() })),
      amnesties: amnestyRows.map((row) => ({ direction: row.creditorId === personId ? "given" : "received", amountCents: row.amountCents, date: row.createdAt.toISOString() })),
      sharedExpenses: fundRows.map((row) => ({ status: row.status, since: iso(row.acceptedAt), until: iso(row.endedAt) })),
      notifications: noticeRows.map((row) => ({ kind: row.kind, title: row.title, body: row.body, createdAt: row.createdAt.toISOString() })),
      termsAcceptances: termsRows.map((row) => ({ version: row.version, acceptedAt: row.acceptedAt.toISOString(), remindersConsent: row.remindersConsent, remindersWithdrawnAt: iso(row.remindersWithdrawnAt) })),
      files: fileRows.map((row) => ({ kind: row.kind, name: row.originalName, sizeBytes: row.sizeBytes, createdAt: row.createdAt.toISOString() })),
      pushDevices: pushRows.length,
    };
  });
}
