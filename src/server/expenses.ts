import "server-only";
import { cache } from "react";
import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { asService, getDb } from "@/db/client";
import { expenseDisputes, expensePayers, expenseShares, expenses, outingParticipants, outingPayers, outings, people } from "@/db/schema";
import { DomainError } from "@/domain/domain-error";
import {
  createExpense,
  reviseExpense as reviseExpenseDomain,
  voidExpense as voidExpenseDomain,
  type Expense,
  type ExpenseStatus,
} from "@/domain/expense";
import type { ExpenseSplitMethod } from "@/domain/expense-status";
import {
  assertCanChangeExpense,
  assertCanRegisterExpense,
  assertPayerHasAccount,
  assertPayersAllowed,
  assertPeopleInOuting,
  peopleInExpense,
} from "@/domain/expense-access";
import { assertExpenseDateAllowed } from "@/domain/expense-date";
import { assertAdmin, assertParticipant } from "@/domain/outing-access";
import type { Payer, SplitRule } from "@/domain/split";

export type ExpenseInput = {
  description: string;
  totalCents: number;
  payers: { personId: string; amountCents: number }[];
  split: { method: "pending" } | { method: "equal"; personIds: string[] } | { method: "exact"; shares: { personId: string; amountCents: number }[] };
  occurredAt: Date;
  idempotencyKey?: string;
};

export type ExpenseView = {
  id: string;
  version: number;
  status: ExpenseStatus;
  description: string;
  totalCents: number;
  splitMethod: ExpenseSplitMethod;
  occurredAt: Date;
  registeredBy: { id: string; name: string };
  payers: { personId: string; name: string; amountCents: number }[];
  shares: { personId: string; name: string; amountCents: number }[];
  voidReason: string | null;
};

export type ExpenseDetail = ExpenseView & { history: ExpenseView[]; canChange: boolean };

/**
 * Everything the checks of an outing need, read in one round trip: the outing, who is in it and who
 * may pay. The membership of the person comes from the same list, instead of a separate query.
 */
export async function outingContext(personId: string, outingId: string) {
  return buildContext(personId, outingId, false);
}

/**
 * For paying and being paid: someone who left the outing still settles what is open there, because leaving does not
 * take away the debt. The database only shows a person the outings they are in, so for someone who left the outing is
 * read by the server, after checking they took part in it. `left` tells the callers to keep reading that way.
 */
export async function paymentContext(personId: string, outingId: string) {
  try {
    return { ...(await buildContext(personId, outingId, false)), left: false };
  } catch (error) {
    if (!(error instanceof DomainError) || error.code !== "outing_not_found") throw error;
    return { ...(await asService(() => buildContext(personId, outingId, true))), left: true };
  }
}

async function buildContext(personId: string, outingId: string, allowLeft: boolean) {
  const [[outingRow], everyone, declared] = await Promise.all([
    getDb().select({ id: outings.id, name: outings.name, kind: outings.kind, status: outings.status }).from(outings).where(eq(outings.id, outingId)),
    getDb()
      .select({ personId: outingParticipants.personId, name: outingParticipants.displayName, role: outingParticipants.role, leftAt: outingParticipants.leftAt })
      .from(outingParticipants)
      .where(and(eq(outingParticipants.outingId, outingId), isNotNull(outingParticipants.confirmedAt))),
    getDb().select({ personId: outingPayers.personId }).from(outingPayers).where(eq(outingPayers.outingId, outingId)),
  ]);
  const mine = everyone.find((participant) => participant.personId === personId && (allowLeft || participant.leftAt === null));
  assertParticipant(outingRow && mine ? { role: mine.role, status: "active" } : null);
  const outing = { ...outingRow, role: mine!.role };
  // Whoever left stays in `names`, so past expenses still show their name, but cannot take part in anything new.
  const participants = everyone.filter((participant) => participant.leftAt === null);
  const declaredIds = new Set(declared.map((row) => row.personId));
  const allowedPayers = participants.filter((participant) => participant.role === "admin" || declaredIds.has(participant.personId));
  return {
    outing,
    participants,
    names: new Map(everyone.map((participant) => [participant.personId, participant.name])),
    participantIds: new Set(participants.map((participant) => participant.personId)),
    /** Everyone who took part, including who left: a debt with someone who left goes on, so they can still pay or be paid. */
    counterpartIds: new Set(everyone.map((participant) => participant.personId)),
    declaredIds,
    allowedPayers,
    allowedPayerIds: new Set(allowedPayers.map((participant) => participant.personId)),
  };
}

/**
 * The same context for read-only screens: several loaders of one page ask for it, so within a
 * single request it is read once. Anything that changes data uses `outingContext`, which always reads fresh.
 */
export const readOutingContext = cache((personId: string, outingId: string) => outingContext(personId, outingId));

export function assertActiveOuting(status: string) {
  if (status !== "active") {
    throw new DomainError("outing_closed", "Este rolê já foi encerrado.");
  }
}

export function toDomainInput(input: ExpenseInput): { payers: Payer[]; split: SplitRule } {
  return {
    payers: input.payers.map((payer) => ({ participantId: payer.personId, amountCents: payer.amountCents })),
    split:
      input.split.method === "pending"
        ? { method: "pending" }
        : input.split.method === "equal"
          ? { method: "equal", participantIds: input.split.personIds }
          : { method: "exact", shares: input.split.shares.map((share) => ({ participantId: share.personId, amountCents: share.amountCents })) },
  };
}

type Reader = Pick<ReturnType<typeof getDb>, "select">;

async function loadViews(outingId: string, names: Map<string, string>, only?: string[], reader: Reader = getDb()) {
  const rows = await reader
    .select()
    .from(expenses)
    .where(only ? and(eq(expenses.outingId, outingId), inArray(expenses.id, only)) : eq(expenses.outingId, outingId))
    .orderBy(desc(expenses.occurredAt), desc(expenses.createdAt));
  if (rows.length === 0) {
    return [];
  }
  const ids = rows.map((row) => row.id);
  const [payers, shares] = await Promise.all([
    reader.select().from(expensePayers).where(inArray(expensePayers.expenseId, ids)),
    reader.select().from(expenseShares).where(inArray(expenseShares.expenseId, ids)),
  ]);
  const nameOf = (personId: string) => names.get(personId) ?? "Pessoa";
  return rows.map<ExpenseView>((row) => ({
    id: row.id,
    version: row.version,
    status: row.status,
    description: row.description,
    totalCents: row.totalCents,
    splitMethod: row.splitMethod,
    occurredAt: row.occurredAt,
    registeredBy: { id: row.registeredBy, name: nameOf(row.registeredBy) },
    payers: payers.filter((payer) => payer.expenseId === row.id).map((payer) => ({ personId: payer.personId, name: nameOf(payer.personId), amountCents: payer.amountCents })),
    shares: shares.filter((share) => share.expenseId === row.id).map((share) => ({ personId: share.personId, name: nameOf(share.personId), amountCents: share.amountCents })),
    voidReason: row.voidReason,
  }));
}

export async function listPayers(personId: string, outingId: string) {
  const context = await readOutingContext(personId, outingId);
  return context.participants.map((participant) => ({
    personId: participant.personId,
    name: participant.name,
    isOwner: participant.role === "admin",
    isPayer: context.allowedPayerIds.has(participant.personId),
  }));
}

/** True for someone with an approved account (not a guest, not a removed person). */
export async function hasAccount(personId: string): Promise<boolean> {
  const [row] = await asService(() =>
    getDb()
      .select({ id: people.id })
      .from(people)
      .where(and(eq(people.id, personId), isNotNull(people.userId), isNotNull(people.accountApprovedAt))),
  );
  return Boolean(row);
}

export async function declarePayer(personId: string, outingId: string, payerPersonId: string) {
  const context = await outingContext(personId, outingId);
  assertAdmin({ role: context.outing.role, status: "active" });
  assertActiveOuting(context.outing.status);
  if (!context.participantIds.has(payerPersonId)) {
    throw new DomainError("person_not_in_outing", "Todas as pessoas da despesa precisam participar do rolê.");
  }
  if (context.allowedPayerIds.has(payerPersonId)) {
    throw new DomainError("already_payer", "Esta pessoa já é pagante.");
  }
  assertPayerHasAccount(await hasAccount(payerPersonId), false);
  await getDb().insert(outingPayers).values({ outingId, personId: payerPersonId, declaredBy: personId });
}

export type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

export async function insertVersion(tx: Tx, outingId: string, personId: string, expense: Expense, idempotencyKey: string | undefined) {
  await tx.insert(expenses).values({
    id: expense.id,
    outingId,
    version: expense.version,
    previousVersionId: expense.previousVersionId,
    description: expense.description,
    totalCents: expense.totalCents,
    splitMethod: expense.split.method,
    occurredAt: expense.occurredAt,
    registeredBy: personId,
    idempotencyKey,
  });
  await tx
    .insert(expensePayers)
    .values(expense.payers.map((payer) => ({ outingId, expenseId: expense.id, personId: payer.participantId, amountCents: payer.amountCents })));
  if (expense.shares.size > 0) {
    await tx
      .insert(expenseShares)
      .values([...expense.shares].map(([shareholder, amountCents]) => ({ outingId, expenseId: expense.id, personId: shareholder, amountCents })));
  }
}

async function findByKey(outingId: string, key: string) {
  const [existing] = await getDb()
    .select({ id: expenses.id })
    .from(expenses)
    .where(and(eq(expenses.outingId, outingId), eq(expenses.idempotencyKey, key)));
  return existing?.id ?? null;
}

export function validate(context: Awaited<ReturnType<typeof outingContext>>, expense: Expense, extraPayerIds: string[] = []) {
  assertPeopleInOuting(peopleInExpense(expense.payers, expense.split), context.participantIds);
  assertPayersAllowed(expense.payers, new Set([...context.allowedPayerIds, ...extraPayerIds]));
}

export async function registerExpense(personId: string, outingId: string, input: ExpenseInput): Promise<string> {
  const context = await outingContext(personId, outingId);
  assertActiveOuting(context.outing.status);
  assertCanRegisterExpense(context.outing.role, context.declaredIds.has(personId));

  if (input.idempotencyKey) {
    const existing = await findByKey(outingId, input.idempotencyKey);
    if (existing) {
      return existing;
    }
  }

  assertExpenseDateAllowed(input.occurredAt);
  const expense = createExpense({
    id: crypto.randomUUID(),
    outingId,
    description: input.description,
    totalCents: input.totalCents,
    ...toDomainInput(input),
    registeredBy: personId,
    occurredAt: input.occurredAt,
    createdAt: new Date(),
  });
  validate(context, expense);

  try {
    await getDb().transaction(async (tx) => insertVersion(tx, outingId, personId, expense, input.idempotencyKey));
  } catch (error) {
    const existing = input.idempotencyKey ? await findByKey(outingId, input.idempotencyKey) : null;
    if (existing) {
      return existing;
    }
    throw error;
  }
  return expense.id;
}

export async function loadCurrent(outingId: string, expenseId: string, names: Map<string, string>, reader: Reader = getDb()) {
  const [view] = await loadViews(outingId, names, [expenseId], reader);
  if (!view) {
    throw new DomainError("expense_not_found", "Despesa não encontrada.");
  }
  const split: SplitRule =
    view.splitMethod === "pending"
      ? { method: "pending" }
      : view.splitMethod === "equal"
        ? { method: "equal", participantIds: view.shares.map((share) => share.personId) }
        : { method: "exact", shares: view.shares.map((share) => ({ participantId: share.personId, amountCents: share.amountCents })) };
  const current: Expense = {
    id: view.id,
    outingId,
    version: view.version,
    previousVersionId: null,
    status: view.status,
    description: view.description,
    totalCents: view.totalCents,
    payers: view.payers.map((payer) => ({ participantId: payer.personId, amountCents: payer.amountCents })),
    split,
    shares: new Map(view.shares.map((share) => [share.personId, share.amountCents])),
    evidence: [],
    registeredBy: view.registeredBy.id,
    occurredAt: view.occurredAt,
    createdAt: new Date(),
    voidedBy: null,
    voidReason: view.voidReason,
  };
  return current;
}

export async function reviseExpense(personId: string, outingId: string, expenseId: string, input: ExpenseInput): Promise<string> {
  const context = await outingContext(personId, outingId);
  const closed = context.outing.status !== "active";
  if (closed) {
    // A closed outing only takes the correction an accepted dispute asked for, in this very expense.
    const [accepted] = await getDb()
      .select({ id: expenseDisputes.id })
      .from(expenseDisputes)
      .where(and(eq(expenseDisputes.expenseId, expenseId), eq(expenseDisputes.outingId, outingId), eq(expenseDisputes.status, "approved")));
    if (!accepted) {
      assertActiveOuting(context.outing.status);
    }
  }
  assertCanRegisterExpense(context.outing.role, context.declaredIds.has(personId));
  const current = await loadCurrent(outingId, expenseId, context.names);
  assertCanChangeExpense(current.registeredBy, personId, context.outing.role);

  if (input.idempotencyKey) {
    const existing = await findByKey(outingId, input.idempotencyKey);
    if (existing) {
      return existing;
    }
  }

  assertExpenseDateAllowed(input.occurredAt);
  const { revision } = reviseExpenseDomain(current, {
    id: crypto.randomUUID(),
    description: input.description,
    totalCents: input.totalCents,
    ...toDomainInput(input),
    registeredBy: personId,
    occurredAt: input.occurredAt,
    createdAt: new Date(),
  });
  validate(context, revision);

  // The database policies for new expenses are written for open outings, so a correction on a
  // closed one is written by the server, after the checks above.
  const run = closed ? asService : <T,>(work: () => Promise<T>) => work();
  try {
    await run(() =>
      getDb().transaction(async (tx) => {
        await insertVersion(tx, outingId, personId, revision, input.idempotencyKey);
        await tx.update(expenses).set({ status: "superseded" }).where(and(eq(expenses.id, current.id), eq(expenses.status, "active")));
      }),
    );
  } catch (error) {
    const existing = input.idempotencyKey ? await findByKey(outingId, input.idempotencyKey) : null;
    if (existing) {
      return existing;
    }
    throw error;
  }
  return revision.id;
}

export async function voidExpense(personId: string, outingId: string, expenseId: string, reason: string) {
  const context = await outingContext(personId, outingId);
  assertActiveOuting(context.outing.status);
  const current = await loadCurrent(outingId, expenseId, context.names);
  assertCanChangeExpense(current.registeredBy, personId, context.outing.role);
  const voided = voidExpenseDomain(current, personId, reason);

  const changed = await getDb()
    .update(expenses)
    .set({ status: "voided", voidedBy: personId, voidReason: voided.voidReason })
    .where(and(eq(expenses.id, current.id), eq(expenses.status, "active")))
    .returning({ id: expenses.id });
  if (changed.length === 0) {
    throw new DomainError("expense_not_active", "Só é possível alterar ou anular a versão ativa da despesa.");
  }
}

export async function listExpenses(personId: string, outingId: string): Promise<ExpenseView[]> {
  const context = await readOutingContext(personId, outingId);
  const all = await loadViews(outingId, context.names);
  return all.filter((expense) => expense.status !== "superseded");
}

export async function getExpense(personId: string, outingId: string, expenseId: string): Promise<ExpenseDetail> {
  const context = await readOutingContext(personId, outingId);
  const [all, links] = await Promise.all([
    loadViews(outingId, context.names),
    getDb().select({ id: expenses.id, previousVersionId: expenses.previousVersionId }).from(expenses).where(eq(expenses.outingId, outingId)),
  ]);
  const byId = new Map(all.map((expense) => [expense.id, expense]));
  const target = byId.get(expenseId);
  if (!target) {
    throw new DomainError("expense_not_found", "Despesa não encontrada.");
  }

  const previousOf = new Map(links.map((link) => [link.id, link.previousVersionId]));
  const history: ExpenseView[] = [];
  for (let cursor = previousOf.get(expenseId) ?? null; cursor; cursor = previousOf.get(cursor) ?? null) {
    const version = byId.get(cursor);
    if (version) {
      history.push(version);
    }
  }
  const canChange = target.status === "active" && (target.registeredBy.id === personId || context.outing.role === "admin");
  return { ...target, history, canChange };
}
