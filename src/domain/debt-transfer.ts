import { allocateProportionally } from "./allocation";
import { DomainError } from "./domain-error";
import { Fraction } from "./fraction";
import { formatCents, type Cents } from "./money";

export const debtTransferStatuses = ["pending", "accepted", "declined", "cancelled"] as const;
export type DebtTransferStatus = (typeof debtTransferStatuses)[number];

/** Part of what was owed to `creditorId` that changed hands: from the person who asked to the one who accepted. */
export type DebtTransferItem = { creditorId: string; amountCents: Cents };

/**
 * "Transferir minha parte", once accepted: what `fromId` owed in the outing now belongs to `toId`, creditor by creditor.
 * Nobody pays anybody: the debt changes hands, and whatever the two settle between them happens outside the app.
 */
export type DebtTransfer = {
  id: string;
  outingId: string;
  fromId: string;
  toId: string;
  acceptedAt: Date;
  items: DebtTransferItem[];
};

export const transferTotal = (transfer: Pick<DebtTransfer, "items">): Cents => transfer.items.reduce((sum, item) => sum + item.amountCents, 0);

/**
 * Splits the amount among the people the asker owes, in proportion to what each one is owed, so every creditor keeps
 * knowing who owes them. The cents that do not divide go to the creditors owed the most.
 */
export function planDebtTransfer(fromId: string, toId: string, amountCents: Cents, owedByCreditor: Map<string, Cents>): DebtTransferItem[] {
  if (fromId === toId) {
    throw new DomainError("transfer_same_person", "Escolha outra pessoa do rolê para assumir a sua parte.");
  }
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
    throw new DomainError("transfer_invalid_amount", "Informe um valor maior que zero.");
  }
  const creditors = [...owedByCreditor].filter(([, owed]) => owed > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const owedCents = creditors.reduce((sum, [, owed]) => sum + owed, 0);
  if (owedCents === 0) {
    throw new DomainError("transfer_nothing_owed", "Você não deve nada neste rolê.");
  }
  if (amountCents > owedCents) {
    throw new DomainError("transfer_above_debt", `Você deve ${formatCents(owedCents)} neste rolê: transfira até esse valor.`);
  }
  const shares = allocateProportionally(
    amountCents,
    creditors.map(([creditorId, owed]) => ({ participantId: creditorId, weight: Fraction.of(owed) })),
    creditors.map(([creditorId]) => creditorId),
  );
  return creditors.map(([creditorId]) => ({ creditorId, amountCents: shares.get(creditorId) ?? 0 })).filter((item) => item.amountCents > 0);
}
