import { DomainError } from "./domain-error";

export type DeletionCheck = {
  /** Expenses of any state, voided ones included: they stay in the history. */
  expenses: number;
  payments: number;
  /** Consumption bills, payer requests, votes, reopenings, debt transfers, amnesties and files of the outing. */
  otherRecords: number;
  /** People other than the owner who are in the outing now. */
  otherMembers: number;
};

/**
 * An outing can be deleted only while nothing financial happened in it and nobody else is in it, so that no one loses
 * a record or finds the outing gone. Returns why not, or null when it can go.
 */
export function outingDeletionBlock(check: DeletionCheck): string | null {
  if (check.expenses > 0 || check.payments > 0 || check.otherRecords > 0) {
    return "Este rolê já tem despesas, pagamentos ou outros registros, que ficam no histórico. Ele não pode ser excluído; quando tudo estiver acertado, encerre-o.";
  }
  if (check.otherMembers > 0) {
    return "Há outras pessoas neste rolê. Remova-as antes de excluir, ou encerre o rolê.";
  }
  return null;
}

export function assertCanDeleteOuting(check: DeletionCheck): void {
  const block = outingDeletionBlock(check);
  if (block) {
    throw new DomainError("outing_cannot_be_deleted", block);
  }
}
