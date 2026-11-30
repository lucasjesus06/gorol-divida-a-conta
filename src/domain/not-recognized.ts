import { allocateProportionally } from "./allocation";
import { DomainError } from "./domain-error";
import { Fraction } from "./fraction";
import type { Expense } from "./expense";
import type { Cents } from "./money";

/** What tells that the person took part in the outing: then "não reconheço este rolê" is not an option. */
export type NotRecognizedInput = {
  isOwner: boolean;
  /** Paid an expense of the outing. */
  paidAnExpense: boolean;
  /** Made, received or had a payment made on their behalf. */
  hasPayments: boolean;
  /** Handed over or took over part of a debt, or has a request for it open. */
  hasTransfers: boolean;
  /** Forgave or was forgiven a debt of this outing. */
  hasAmnesties: boolean;
  /** Marked items in a bill that is still open. */
  hasOpenBillClaims: boolean;
};

/** Why the person cannot leave saying they did not take part, or null when they can. */
export function notRecognizedBlocker(input: NotRecognizedInput): string | null {
  if (input.isOwner) return "O dono não sai do rolê: encerre o rolê ou passe ele para outra pessoa.";
  if (input.paidAnExpense) return "Você pagou uma despesa deste rolê, então participou dele.";
  if (input.hasPayments) return "Há pagamentos seus neste rolê, então você participou dele.";
  if (input.hasTransfers) return "Você tem uma transferência de parte neste rolê, então participou dele.";
  if (input.hasAmnesties) return "Há uma dívida perdoada com você neste rolê, então você participou dele.";
  if (input.hasOpenBillClaims) return "Você marcou itens numa conta ainda aberta deste rolê.";
  return null;
}

export function assertCanLeaveAsNotParticipant(input: NotRecognizedInput): void {
  const blocker = notRecognizedBlocker(input);
  if (blocker) throw new DomainError("not_recognized_not_allowed", blocker);
}

/**
 * The shares of an expense without the person who left saying they did not take part. Their part goes to the others
 * in the expense, in proportion to what each one already had. When nobody else was in it, it goes back to whoever
 * paid, in proportion to what each one paid: it was spent on nobody else.
 */
export function sharesWithout(expense: Pick<Expense, "shares" | "payers">, leaverId: string): { participantId: string; amountCents: Cents }[] {
  const leaverShare = expense.shares.get(leaverId) ?? 0;
  const others = [...expense.shares].filter(([participantId, share]) => participantId !== leaverId && share > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const receivers =
    others.length > 0
      ? others.map(([participantId, share]) => ({ participantId, weight: Fraction.of(share) }))
      : expense.payers.filter((payer) => payer.amountCents > 0).map((payer) => ({ participantId: payer.participantId, weight: Fraction.of(payer.amountCents) }));
  const result = new Map(others);
  if (leaverShare > 0) {
    const extra = allocateProportionally(leaverShare, receivers, receivers.map((receiver) => receiver.participantId));
    for (const [participantId, amount] of extra) {
      result.set(participantId, (result.get(participantId) ?? 0) + amount);
    }
  }
  return [...result].map(([participantId, amountCents]) => ({ participantId, amountCents }));
}
