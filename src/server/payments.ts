import "server-only";
import { and, desc, eq, inArray, notExists } from "drizzle-orm";
import { asService, getDb } from "@/db/client";
import { outingParticipants, outings, paymentReceiptReadings, payments } from "@/db/schema";
import { DomainError } from "@/domain/domain-error";
import {
  confirmPayment as confirmPaymentDomain,
  declarePayment as declarePaymentDomain,
  rejectPayment as rejectPaymentDomain,
  type ConfirmationSource,
  type Payment,
  type PaymentStatus,
} from "@/domain/payment";
import { paymentDeclared } from "@/domain/notification";
import type { ReceiptIssue } from "@/domain/pix-receipt";
import { assertActiveOuting, paymentContext, readOutingContext } from "./expenses";
import { notify } from "./push";
import { areSharingNow } from "./shared-funds";

export type PaymentView = {
  id: string;
  from: { id: string; name: string };
  to: { id: string; name: string };
  onBehalfOf: { id: string; name: string } | null;
  amountCents: number;
  status: PaymentStatus;
  confirmedBy: ConfirmationSource | null;
  declaredAt: Date;
  resolvedAt: Date | null;
  canResolve: boolean;
  /** What was read from the receipt, with every difference from the declared payment. */
  receipt: { amountCents: number | null; date: string | null; recipientName: string | null; issues: ReceiptIssue[] } | null;
  /** The payer can still send the receipt. */
  canSendReceipt: boolean;
  contestableUntil: Date | null;
  contestReason: string | null;
  /** The creditor can still say the money did not arrive. */
  canContest: boolean;
};

async function findByKey(outingId: string, key: string) {
  const [existing] = await getDb()
    .select({ id: payments.id })
    .from(payments)
    .where(and(eq(payments.outingId, outingId), eq(payments.idempotencyKey, key)));
  return existing?.id ?? null;
}

export async function declarePayment(
  personId: string,
  outingId: string,
  input: { toId: string; amountCents: number; onBehalfOfId?: string; idempotencyKey?: string },
): Promise<string> {
  const context = await paymentContext(personId, outingId);
  assertActiveOuting(context.outing.status);
  // Someone who left no longer sees the outing in the database: what they do here is read and written by the server.
  const run = context.left ? asService : <T,>(work: () => Promise<T>) => work();
  return run(() => declareIn(context, personId, outingId, input));
}

async function declareIn(
  context: Awaited<ReturnType<typeof paymentContext>>,
  personId: string,
  outingId: string,
  input: { toId: string; amountCents: number; onBehalfOfId?: string; idempotencyKey?: string },
): Promise<string> {
  const involved = [input.toId, ...(input.onBehalfOfId ? [input.onBehalfOfId] : [])];
  if (involved.some((id) => !context.counterpartIds.has(id))) {
    throw new DomainError("person_not_in_outing", "Todas as pessoas da despesa precisam participar do rolê.");
  }

  if (input.idempotencyKey) {
    const existing = await findByKey(outingId, input.idempotencyKey);
    if (existing) {
      return existing;
    }
  }
  if (await areSharingNow(personId, input.toId)) {
    throw new DomainError("shared_fund_no_payment", "Vocês dividem as mesmas despesas, então não há o que pagar entre vocês.");
  }

  const payment = declarePaymentDomain({
    id: crypto.randomUUID(),
    outingId,
    fromId: personId,
    toId: input.toId,
    amountCents: input.amountCents,
    onBehalfOfId: input.onBehalfOfId ?? null,
    declaredAt: new Date(),
  });
  try {
    await getDb().insert(payments).values({
      id: payment.id,
      outingId,
      fromId: payment.fromId,
      toId: payment.toId,
      onBehalfOfId: payment.onBehalfOfId,
      amountCents: payment.amountCents,
      declaredAt: payment.declaredAt,
      idempotencyKey: input.idempotencyKey,
    });
  } catch (error) {
    const existing = input.idempotencyKey ? await findByKey(outingId, input.idempotencyKey) : null;
    if (existing) {
      return existing;
    }
    throw error;
  }
  await notify(
    input.toId,
    paymentDeclared({
      fromName: context.names.get(personId) ?? "Alguém",
      amountCents: payment.amountCents,
      outingId,
      outingName: context.outing.name,
    }),
  );
  return payment.id;
}

export async function listPayments(personId: string, outingId: string): Promise<PaymentView[]> {
  const context = await readOutingContext(personId, outingId);
  const [rows, readings] = await Promise.all([
    getDb().select().from(payments).where(eq(payments.outingId, outingId)).orderBy(desc(payments.declaredAt)),
    getDb().select().from(paymentReceiptReadings).where(eq(paymentReceiptReadings.outingId, outingId)),
  ]);
  const readingOf = new Map(readings.map((reading) => [reading.paymentId, reading]));
  const nameOf = (id: string) => context.names.get(id) ?? "Pessoa";
  const now = new Date();
  return rows.map((row) => {
    const reading = readingOf.get(row.id);
    return {
      id: row.id,
      from: { id: row.fromId, name: nameOf(row.fromId) },
      to: { id: row.toId, name: nameOf(row.toId) },
      onBehalfOf: row.onBehalfOfId ? { id: row.onBehalfOfId, name: nameOf(row.onBehalfOfId) } : null,
      amountCents: row.amountCents,
      status: row.status,
      confirmedBy: row.confirmedBy,
      declaredAt: row.declaredAt,
      resolvedAt: row.resolvedAt,
      canResolve: (row.status === "declared" || row.status === "contested") && row.toId === personId,
      receipt: reading ? { amountCents: reading.amountCents, date: reading.readDate, recipientName: reading.recipientName, issues: reading.issues as ReceiptIssue[] } : null,
      canSendReceipt: row.status === "declared" && row.fromId === personId && !reading,
      contestableUntil: row.contestableUntil,
      contestReason: row.contestReason,
      canContest: row.status === "confirmed" && row.confirmedBy === "receipt" && row.toId === personId && row.contestableUntil !== null && row.contestableUntil > now,
    };
  });
}

async function loadPayment(outingId: string, paymentId: string): Promise<Payment> {
  const [row] = await getDb().select().from(payments).where(and(eq(payments.id, paymentId), eq(payments.outingId, outingId)));
  if (!row) {
    throw new DomainError("payment_not_found", "Pagamento não encontrado.");
  }
  return {
    id: row.id,
    outingId: row.outingId,
    fromId: row.fromId,
    toId: row.toId,
    amountCents: row.amountCents,
    onBehalfOfId: row.onBehalfOfId,
    status: row.status,
    proof: null,
    confirmedBy: row.confirmedBy,
    contestableUntil: row.contestableUntil,
    contestReason: row.contestReason,
    declaredAt: row.declaredAt,
    resolvedAt: row.resolvedAt,
  };
}

export async function confirmPayment(personId: string, outingId: string, paymentId: string) {
  const context = await paymentContext(personId, outingId);
  assertActiveOuting(context.outing.status);
  const run = context.left ? asService : <T,>(work: () => Promise<T>) => work();
  await run(async () => {
    const confirmed = confirmPaymentDomain(await loadPayment(outingId, paymentId), personId, new Date());
    const changed = await getDb()
      .update(payments)
      .set({ status: "confirmed", confirmedBy: "creditor", resolvedAt: confirmed.resolvedAt, contestableUntil: null, contestReason: null })
      .where(and(eq(payments.id, paymentId), inArray(payments.status, ["declared", "contested"])))
      .returning({ id: payments.id });
    if (changed.length === 0) {
      throw new DomainError("payment_already_resolved", "Este pagamento já foi confirmado ou recusado.");
    }
  });
}

export async function rejectPayment(personId: string, outingId: string, paymentId: string) {
  const context = await paymentContext(personId, outingId);
  assertActiveOuting(context.outing.status);
  const run = context.left ? asService : <T,>(work: () => Promise<T>) => work();
  await run(async () => {
    const rejected = rejectPaymentDomain(await loadPayment(outingId, paymentId), personId, new Date());
    const changed = await getDb()
      .update(payments)
      .set({ status: "rejected", resolvedAt: rejected.resolvedAt, contestableUntil: null, contestReason: null })
      .where(and(eq(payments.id, paymentId), inArray(payments.status, ["declared", "contested"])))
      .returning({ id: payments.id });
    if (changed.length === 0) {
      throw new DomainError("payment_already_resolved", "Este pagamento já foi confirmado ou recusado.");
    }
  });
}

export type AwaitingPayment = { id: string; outingId: string; outingName: string; toName: string; amountCents: number; declaredAt: Date };

/** The payments the person declared that still wait for a receipt, in outings that are still open: where a shared receipt can go. */
export async function listMyAwaitingPayments(personId: string): Promise<AwaitingPayment[]> {
  const rows = await getDb()
    .select({
      id: payments.id,
      outingId: payments.outingId,
      outingName: outings.name,
      toName: outingParticipants.displayName,
      amountCents: payments.amountCents,
      declaredAt: payments.declaredAt,
    })
    .from(payments)
    .innerJoin(outings, eq(outings.id, payments.outingId))
    .innerJoin(outingParticipants, and(eq(outingParticipants.outingId, payments.outingId), eq(outingParticipants.personId, payments.toId)))
    .where(
      and(
        eq(payments.fromId, personId),
        eq(payments.status, "declared"),
        eq(outings.status, "active"),
        notExists(getDb().select({ id: paymentReceiptReadings.id }).from(paymentReceiptReadings).where(eq(paymentReceiptReadings.paymentId, payments.id))),
      ),
    )
    .orderBy(desc(payments.declaredAt));
  return rows;
}
